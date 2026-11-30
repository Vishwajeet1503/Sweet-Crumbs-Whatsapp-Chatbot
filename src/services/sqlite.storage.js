const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const { config } = require("../config/env");

let db;
function init(dbPath = config.dbPath) {
  if (db) return db;
  if (dbPath !== ":memory:")
    fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS seen_messages (id TEXT PRIMARY KEY, at INTEGER);
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone TEXT NOT NULL,
      direction TEXT NOT NULL,
      sender TEXT NOT NULL,
      text TEXT,
      wamid TEXT,
      status TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS messages_wamid_uq ON messages(wamid) WHERE wamid IS NOT NULL;
    CREATE INDEX IF NOT EXISTS messages_phone_idx ON messages(phone, id);
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      ref_id TEXT NOT NULL,
      title TEXT,
      body TEXT,
      created_at INTEGER NOT NULL,
      read_at INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS notifications_ref_uq ON notifications(type, ref_id);
    CREATE TABLE IF NOT EXISTS conversation_reads (phone TEXT PRIMARY KEY, last_read_id INTEGER);
    CREATE TABLE IF NOT EXISTS contacts (phone TEXT PRIMARY KEY, last_inbound_at INTEGER, opted_out INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS sessions (phone TEXT PRIMARY KEY, data TEXT);
    CREATE TABLE IF NOT EXISTS history (id INTEGER PRIMARY KEY AUTOINCREMENT, phone TEXT, role TEXT, text TEXT);
    CREATE TABLE IF NOT EXISTS message_status (id TEXT, status TEXT, at INTEGER);
    CREATE TABLE IF NOT EXISTS handoffs (phone TEXT PRIMARY KEY, status TEXT, requested_at INTEGER, reason TEXT);
    CREATE TABLE IF NOT EXISTS orders (
      n INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id TEXT, phone TEXT, name TEXT, mobile TEXT, flavour TEXT, size TEXT, qty INTEGER,
      total INTEGER, payment_status TEXT, payment_link TEXT, order_status TEXT, delivery_status TEXT,
      required_at TEXT, receive TEXT, address TEXT, message TEXT, created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS auth_failures (ip TEXT PRIMARY KEY, fails INTEGER, window_start INTEGER);
    CREATE INDEX IF NOT EXISTS orders_phone_idx ON orders(phone);
    CREATE INDEX IF NOT EXISTS history_phone_idx ON history(phone, id);
    CREATE INDEX IF NOT EXISTS handoffs_open_idx ON handoffs(status, requested_at);
  `);
  // Older databases: add the "done" flag. Existing rows count as done (default 1).
  if (
    !db
      .prepare("PRAGMA table_info(seen_messages)")
      .all()
      .some((c) => c.name === "done")
  ) {
    db.exec("ALTER TABLE seen_messages ADD COLUMN done INTEGER DEFAULT 1");
  }
  return db;
}
const d = () => init();

// A message is "claimed" when processing starts and marked done when it finishes.
// Returns true if this attempt should process the message: it is new, or an earlier attempt
// never finished (crash/timeout) and is older than RECLAIM_MS, so a Meta retry can succeed.
const RECLAIM_MS = Number(process.env.SEEN_RECLAIM_MS) || 60000;
function markSeen(id) {
  if (!id) return true;
  const now = Date.now();
  const r = d()
    .prepare(
      "INSERT OR IGNORE INTO seen_messages (id, at, done) VALUES (?, ?, 0)",
    )
    .run(id, now);
  d()
    .prepare("DELETE FROM seen_messages WHERE at < ?")
    .run(now - 7 * 24 * 3600 * 1000);
  if (r.changes === 1) return true;
  return (
    d()
      .prepare(
        "UPDATE seen_messages SET at = ? WHERE id = ? AND done = 0 AND at < ?",
      )
      .run(now, id, now - RECLAIM_MS).changes === 1
  );
}
function markDone(id) {
  if (id) d().prepare("UPDATE seen_messages SET done = 1 WHERE id = ?").run(id);
}

// ---- admin login protection: 10 wrong keys in 15 minutes locks that address for the rest of the window ----
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const AUTH_MAX_FAILS = 10;
function authLocked(ip) {
  const r = d()
    .prepare("SELECT fails, window_start FROM auth_failures WHERE ip = ?")
    .get(ip);
  return (
    !!r &&
    Number(r.window_start) > Date.now() - AUTH_WINDOW_MS &&
    Number(r.fails) >= AUTH_MAX_FAILS
  );
}
function authFailed(ip) {
  const now = Date.now();
  const cut = now - AUTH_WINDOW_MS;
  d()
    .prepare(
      `INSERT INTO auth_failures (ip, fails, window_start) VALUES (?, 1, ?)
     ON CONFLICT(ip) DO UPDATE SET
       fails = CASE WHEN window_start > ? THEN fails + 1 ELSE 1 END,
       window_start = CASE WHEN window_start > ? THEN window_start ELSE ? END`,
    )
    .run(ip, now, cut, cut, now);
  d().prepare("DELETE FROM auth_failures WHERE window_start < ?").run(cut);
}

function getSession(phone) {
  const row = d()
    .prepare("SELECT data FROM sessions WHERE phone = ?")
    .get(phone);
  return row ? JSON.parse(row.data) : { state: "idle", draft: {} };
}
function saveSession(phone, s) {
  d()
    .prepare(
      "INSERT INTO sessions (phone, data) VALUES (?, ?) ON CONFLICT(phone) DO UPDATE SET data = excluded.data",
    )
    .run(phone, JSON.stringify(s));
}

// Keep only the last N turns -> small prompts -> low token cost.
function addHistory(phone, role, text, keep = 6) {
  d()
    .prepare("INSERT INTO history (phone, role, text) VALUES (?, ?, ?)")
    .run(phone, role, String(text).slice(0, 500));
  d()
    .prepare(
      `DELETE FROM history WHERE phone = ? AND id NOT IN
    (SELECT id FROM history WHERE phone = ? ORDER BY id DESC LIMIT ?)`,
    )
    .run(phone, phone, keep);
}
function getHistory(phone) {
  return d()
    .prepare("SELECT role, text FROM history WHERE phone = ? ORDER BY id")
    .all(phone);
}

function recordStatus(id, status) {
  d()
    .prepare("INSERT INTO message_status (id, status, at) VALUES (?, ?, ?)")
    .run(id, status, Date.now());
}

function createOrder(o) {
  const ins = d()
    .prepare(
      `INSERT INTO orders (order_id, phone, name, mobile, flavour, size, qty, total,
    payment_status, payment_link, order_status, delivery_status, required_at, receive, address, message, created_at)
    VALUES ('', ?, ?, ?, ?, ?, ?, ?, 'Pending', '', 'Confirmed', 'Not Dispatched', ?, ?, ?, ?, ?)`,
    )
    .run(
      o.phone,
      o.name,
      o.mobile,
      o.flavour,
      o.size,
      o.qty,
      o.total,
      o.required_at,
      o.receive,
      o.address || "",
      o.message || "",
      new Date().toISOString(),
    );
  const n = Number(ins.lastInsertRowid);
  const orderId = `O-${1000 + n}`;
  d().prepare("UPDATE orders SET order_id = ? WHERE n = ?").run(orderId, n);
  return getOrder(orderId);
}
const getOrder = (orderId) =>
  d()
    .prepare("SELECT * FROM orders WHERE order_id = ?")
    .get(String(orderId).toUpperCase()) || null;
function setPaymentLink(orderId, link) {
  d()
    .prepare("UPDATE orders SET payment_link = ? WHERE order_id = ?")
    .run(link, orderId);
}
function setPaymentStatus(orderId, status) {
  d()
    .prepare("UPDATE orders SET payment_status = ? WHERE order_id = ?")
    .run(status, orderId);
}
function cancelOrder(orderId) {
  d()
    .prepare(
      "UPDATE orders SET order_status = 'Cancelled', delivery_status = 'Cancelled' WHERE order_id = ?",
    )
    .run(orderId);
}
// Recent order for same phone with identical details in the last 10 min (duplicate protection)
function findRecentDuplicate(o) {
  return (
    d()
      .prepare(
        `SELECT * FROM orders WHERE phone = ? AND flavour = ? AND size = ? AND qty = ? AND required_at = ?
    AND order_status != 'Cancelled' AND created_at > ?`,
      )
      .get(
        o.phone,
        o.flavour,
        o.size,
        o.qty,
        o.required_at,
        new Date(Date.now() - 10 * 60 * 1000).toISOString(),
      ) || null
  );
}
// Customers are derived from orders until a dedicated customer/consent table is introduced.
function listCustomers() {
  return d()
    .prepare(
      `SELECT phone, MAX(name) AS name, MAX(mobile) AS mobile,
    COUNT(*) AS order_count, MAX(created_at) AS last_order_at
    FROM orders WHERE phone IS NOT NULL AND phone != ''
    GROUP BY phone ORDER BY last_order_at DESC`,
    )
    .all();
}

function touchContact(phone) {
  d()
    .prepare(
      `INSERT INTO contacts (phone, last_inbound_at, opted_out) VALUES (?, ?, 0)
    ON CONFLICT(phone) DO UPDATE SET last_inbound_at = excluded.last_inbound_at`,
    )
    .run(phone, Date.now());
}
function getContact(phone) {
  const r = d()
    .prepare(
      "SELECT phone, last_inbound_at, opted_out FROM contacts WHERE phone = ?",
    )
    .get(phone);
  return r
    ? {
        phone: r.phone,
        lastInboundAt: Number(r.last_inbound_at) || 0,
        optedOut: !!r.opted_out,
      }
    : null;
}
function setOptOut(phone, flag) {
  d()
    .prepare(
      `INSERT INTO contacts (phone, last_inbound_at, opted_out) VALUES (?, 0, ?)
    ON CONFLICT(phone) DO UPDATE SET opted_out = excluded.opted_out`,
    )
    .run(phone, flag ? 1 : 0);
}
const ORDER_FIELDS = ["payment_status", "order_status", "delivery_status"];
function listOrders(limit = 200) {
  return d()
    .prepare("SELECT * FROM orders ORDER BY n DESC LIMIT ?")
    .all(Math.min(Number(limit) || 200, 500));
}
function setOrderField(orderId, field, value) {
  if (!ORDER_FIELDS.includes(field)) throw new Error("Invalid field");
  d()
    .prepare(`UPDATE orders SET ${field} = ? WHERE order_id = ?`)
    .run(String(value), orderId);
  return getOrder(orderId);
}

// ---- human handoff ----
function openHandoff(phone, reason) {
  d()
    .prepare(
      `INSERT INTO handoffs (phone, status, requested_at, reason) VALUES (?, 'open', ?, ?)
    ON CONFLICT(phone) DO UPDATE SET status = 'open', requested_at = excluded.requested_at, reason = excluded.reason`,
    )
    .run(phone, Date.now(), String(reason || "").slice(0, 200));
}
function getHandoff(phone) {
  const r = d().prepare("SELECT * FROM handoffs WHERE phone = ?").get(phone);
  return r
    ? {
        phone: r.phone,
        status: r.status,
        requestedAt: Number(r.requested_at) || 0,
        reason: r.reason || "",
      }
    : null;
}
function resolveHandoff(phone) {
  d()
    .prepare("UPDATE handoffs SET status = 'resolved' WHERE phone = ?")
    .run(phone);
}
function listOpenHandoffs(sinceMs) {
  return d()
    .prepare(
      "SELECT * FROM handoffs WHERE status = 'open' AND requested_at > ? ORDER BY requested_at DESC",
    )
    .all(sinceMs)
    .map((r) => ({
      phone: r.phone,
      requestedAt: Number(r.requested_at) || 0,
      reason: r.reason || "",
    }));
}

// ---- full conversation log (customer, bot and admin messages) ----
const STATUS_RANK_SQL =
  "CASE %s WHEN 'read' THEN 3 WHEN 'delivered' THEN 2 WHEN 'sent' THEN 1 WHEN 'failed' THEN 4 ELSE 0 END";
function addMessage(m) {
  const r = d()
    .prepare(
      `INSERT INTO messages (phone, direction, sender, text, wamid, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
    )
    .run(
      String(m.phone),
      m.direction,
      m.sender,
      String(m.text == null ? "" : m.text).slice(0, 4000),
      m.wamid || null,
      m.status || (m.direction === "in" ? "received" : "sent"),
      m.createdAt || Date.now(),
    );
  return { inserted: r.changes === 1 };
}
// A status can only move forward: sent -> delivered -> read. "failed" always wins.
function updateMessageStatus(wamid, status) {
  d()
    .prepare(
      `UPDATE messages SET status = ? WHERE wamid = ? AND ${STATUS_RANK_SQL.replace("%s", "status")} < ${STATUS_RANK_SQL.replace("%s", "?")}`,
    )
    .run(status, wamid, status);
}
function listMessages(phone, { limit = 50, beforeId = 0 } = {}) {
  const n = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const rows = beforeId
    ? d()
        .prepare(
          "SELECT * FROM messages WHERE phone = ? AND id < ? ORDER BY id DESC LIMIT ?",
        )
        .all(String(phone), Number(beforeId), n)
    : d()
        .prepare(
          "SELECT * FROM messages WHERE phone = ? ORDER BY id DESC LIMIT ?",
        )
        .all(String(phone), n);
  return rows.reverse().map((r) => ({
    id: Number(r.id),
    direction: r.direction,
    sender: r.sender,
    text: r.text,
    status: r.status,
    wamid: r.wamid,
    createdAt: Number(r.created_at),
  }));
}

// ---- dashboard notifications (one per order: the unique key stops duplicates) ----
function addNotification(n) {
  const r = d()
    .prepare(
      "INSERT INTO notifications (type, ref_id, title, body, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING",
    )
    .run(
      n.type,
      String(n.refId),
      String(n.title || "").slice(0, 200),
      String(n.body || "").slice(0, 1000),
      Date.now(),
    );
  return { inserted: r.changes === 1 };
}
function listNotifications(limit = 30) {
  return d()
    .prepare("SELECT * FROM notifications ORDER BY id DESC LIMIT ?")
    .all(Math.min(Math.max(Number(limit) || 30, 1), 100))
    .map((r) => ({
      id: Number(r.id),
      type: r.type,
      refId: r.ref_id,
      title: r.title,
      body: r.body,
      createdAt: Number(r.created_at),
      read: r.read_at != null,
    }));
}
function countUnreadNotifications() {
  return Number(
    d()
      .prepare("SELECT COUNT(*) AS c FROM notifications WHERE read_at IS NULL")
      .get().c,
  );
}
function markNotificationsRead(ids) {
  const now = Date.now();
  if (ids === "all")
    d()
      .prepare("UPDATE notifications SET read_at = ? WHERE read_at IS NULL")
      .run(now);
  else
    for (const id of ids)
      d()
        .prepare(
          "UPDATE notifications SET read_at = ? WHERE id = ? AND read_at IS NULL",
        )
        .run(now, Number(id));
}

// ---- inbox: handoff conversations with last message and unread count ----
function listHandoffs(sinceMs) {
  return d()
    .prepare(
      "SELECT * FROM handoffs WHERE requested_at > ? ORDER BY requested_at DESC",
    )
    .all(sinceMs)
    .map((r) => ({
      phone: r.phone,
      status: r.status,
      requestedAt: Number(r.requested_at) || 0,
      reason: r.reason || "",
    }));
}
function conversationMeta(phone, sinceMs) {
  const p = String(phone);
  const last = d()
    .prepare("SELECT * FROM messages WHERE phone = ? ORDER BY id DESC LIMIT 1")
    .get(p);
  const unread = d()
    .prepare(
      "SELECT COUNT(*) AS c FROM messages WHERE phone = ? AND direction = 'in' AND id > COALESCE((SELECT last_read_id FROM conversation_reads WHERE phone = ?), 0)",
    )
    .get(p, p).c;
  const replied = d()
    .prepare(
      "SELECT 1 AS x FROM messages WHERE phone = ? AND sender = 'admin' AND created_at >= ? LIMIT 1",
    )
    .get(p, sinceMs);
  return {
    last: last
      ? {
          id: Number(last.id),
          text: last.text,
          sender: last.sender,
          direction: last.direction,
          createdAt: Number(last.created_at),
          status: last.status,
        }
      : null,
    unread: Number(unread),
    adminReplied: !!replied,
  };
}
function markConversationRead(phone) {
  const p = String(phone);
  const m =
    d().prepare("SELECT MAX(id) AS m FROM messages WHERE phone = ?").get(p).m ||
    0;
  d()
    .prepare(
      "INSERT INTO conversation_reads (phone, last_read_id) VALUES (?, ?) ON CONFLICT(phone) DO UPDATE SET last_read_id = excluded.last_read_id",
    )
    .run(p, m);
}

// ---- cheap "did anything change?" fingerprint for dashboard polling ----
function eventsParts() {
  const one = (sql) => d().prepare(sql).get();
  const m = one(
    "SELECT COALESCE(MAX(id), 0) AS a, COUNT(*) AS c FROM messages",
  );
  const st = d()
    .prepare(
      "SELECT status, COUNT(*) AS c FROM messages WHERE direction = 'out' AND sender = 'admin' GROUP BY status",
    )
    .all();
  const n = one(
    "SELECT COALESCE(MAX(id), 0) AS a, COUNT(*) AS u FROM notifications WHERE read_at IS NULL",
  );
  const o = d()
    .prepare(
      "SELECT order_status, payment_status, delivery_status, COUNT(*) AS c, MAX(n) AS m FROM orders GROUP BY 1, 2, 3",
    )
    .all();
  const h = one(
    "SELECT COALESCE(MAX(requested_at), 0) AS a, COUNT(*) AS c, SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS o FROM handoffs",
  );
  return {
    messages: [m.a, m.c, st.map((x) => x.status + x.c).join(",")].join("."),
    notifications: [n.a, n.u].join("."),
    orders: o
      .map((x) =>
        [x.order_status, x.payment_status, x.delivery_status, x.c, x.m].join(
          ":",
        ),
      )
      .join(","),
    handoffs: [h.a, h.c, h.o || 0].join("."),
  };
}

// Phones the owner has written to one-to-one recently (broadcasts are tagged differently and excluded).
function listOwnerChatPhones(sinceMs) {
  return d()
    .prepare(
      "SELECT DISTINCT phone FROM messages WHERE direction = 'out' AND sender = 'admin' AND created_at > ?",
    )
    .all(sinceMs)
    .map((r) => r.phone);
}

// Removes the dashboard copy of a chat. "clear" keeps the conversation; "delete" also forgets the request.
// Orders and the customer's STOP / 24-hour-window record are never touched.
function clearMessages(phone) {
  d().prepare("DELETE FROM messages WHERE phone = ?").run(String(phone));
  d()
    .prepare("DELETE FROM conversation_reads WHERE phone = ?")
    .run(String(phone));
}
function deleteConversation(phone) {
  clearMessages(phone);
  d().prepare("DELETE FROM history WHERE phone = ?").run(String(phone));
  d().prepare("DELETE FROM handoffs WHERE phone = ?").run(String(phone));
}

// A customer's orders that are still in progress. Picked-up / delivered orders are hidden (kept in the database).
function listOrdersBetween(fromIso, toIso) {
  return d()
    .prepare(
      "SELECT * FROM orders WHERE created_at >= ? AND created_at < ? ORDER BY n",
    )
    .all(String(fromIso), String(toIso));
}
function listOrdersByPhone(phone, limit = 9) {
  return d()
    .prepare(
      "SELECT * FROM orders WHERE phone = ? AND order_status != 'Completed' AND COALESCE(delivery_status, '') NOT IN ('Picked Up', 'Delivered') ORDER BY n DESC LIMIT ?",
    )
    .all(String(phone), Math.min(Math.max(Number(limit) || 9, 1), 20));
}

function healthCheck() {
  try {
    const row = d().prepare("SELECT 1 AS ok").get();
    return row && row.ok === 1;
  } catch (_) {
    return false;
  }
}

function close() {
  if (db) {
    db.close();
    db = null;
  }
}

module.exports = {
  init,
  close,
  healthCheck,
  markSeen,
  markDone,
  authLocked,
  authFailed,
  getSession,
  saveSession,
  addHistory,
  getHistory,
  recordStatus,
  addMessage,
  updateMessageStatus,
  listMessages,
  clearMessages,
  deleteConversation,
  listOwnerChatPhones,
  eventsParts,
  addNotification,
  listNotifications,
  countUnreadNotifications,
  markNotificationsRead,
  listHandoffs,
  conversationMeta,
  markConversationRead,
  createOrder,
  getOrder,
  setPaymentLink,
  setPaymentStatus,
  cancelOrder,
  findRecentDuplicate,
  listCustomers,
  touchContact,
  getContact,
  setOptOut,
  listOrders,
  listOrdersBetween,
  listOrdersByPhone,
  setOrderField,
  openHandoff,
  getHandoff,
  resolveHandoff,
  listOpenHandoffs,
};
