const { Pool } = require("pg");
const { config } = require("../config/env");

if (!config.databaseUrl) {
  throw new Error("DATABASE_URL is not configured");
}

const pool = new Pool({
  connectionString: config.databaseUrl,
  // PGSSL=disable is only for a local test database that has no TLS.
  ssl: process.env.PGSSL === "disable" ? false : { rejectUnauthorized: false },
  max: 1,
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 30000,
  keepAlive: true,
});

let initPromise;

async function init() {
  if (!initPromise) {
    initPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS messages (
          id BIGSERIAL PRIMARY KEY,
          phone TEXT NOT NULL,
          direction TEXT NOT NULL,
          sender TEXT NOT NULL,
          text TEXT,
          wamid TEXT,
          status TEXT,
          created_at BIGINT NOT NULL
        );
        CREATE UNIQUE INDEX IF NOT EXISTS messages_wamid_uq ON messages(wamid) WHERE wamid IS NOT NULL;
        CREATE INDEX IF NOT EXISTS messages_phone_idx ON messages(phone, id);

        CREATE TABLE IF NOT EXISTS notifications (
          id BIGSERIAL PRIMARY KEY,
          type TEXT NOT NULL,
          ref_id TEXT NOT NULL,
          title TEXT,
          body TEXT,
          created_at BIGINT NOT NULL,
          read_at BIGINT
        );
        CREATE UNIQUE INDEX IF NOT EXISTS notifications_ref_uq ON notifications(type, ref_id);
        CREATE TABLE IF NOT EXISTS conversation_reads (phone TEXT PRIMARY KEY, last_read_id BIGINT);

        CREATE TABLE IF NOT EXISTS seen_messages (
          id TEXT PRIMARY KEY,
          at BIGINT
        );

        CREATE TABLE IF NOT EXISTS handoffs (
  phone TEXT PRIMARY KEY,
  status TEXT,
  requested_at BIGINT,
  reason TEXT
);

        CREATE TABLE IF NOT EXISTS contacts (
  phone TEXT PRIMARY KEY,
  last_inbound_at BIGINT DEFAULT 0,
  opted_out BOOLEAN DEFAULT FALSE
);

        CREATE TABLE IF NOT EXISTS sessions (
          phone TEXT PRIMARY KEY,
          data JSONB
        );

        CREATE TABLE IF NOT EXISTS history (
          id BIGSERIAL PRIMARY KEY,
          phone TEXT,
          role TEXT,
          text TEXT
        );

        CREATE TABLE IF NOT EXISTS message_status (
          id TEXT,
          status TEXT,
          at BIGINT
        );

        CREATE TABLE IF NOT EXISTS orders (
          n BIGSERIAL PRIMARY KEY,
          order_id TEXT UNIQUE,
          phone TEXT,
          name TEXT,
          mobile TEXT,
          flavour TEXT,
          size TEXT,
          qty INTEGER,
          total INTEGER,
          payment_status TEXT,
          payment_link TEXT,
          order_status TEXT,
          delivery_status TEXT,
          required_at TEXT,
          receive TEXT,
          address TEXT,
          message TEXT,
          created_at TEXT
        );

        CREATE TABLE IF NOT EXISTS auth_failures (
          ip TEXT PRIMARY KEY,
          fails INTEGER,
          window_start BIGINT
        );

        -- Older databases: add the "done" flag. Existing rows count as done (default TRUE).
        ALTER TABLE seen_messages ADD COLUMN IF NOT EXISTS done BOOLEAN DEFAULT TRUE;

        CREATE INDEX IF NOT EXISTS orders_phone_idx ON orders(phone);
        CREATE INDEX IF NOT EXISTS history_phone_idx ON history(phone, id);
        CREATE INDEX IF NOT EXISTS handoffs_open_idx ON handoffs(status, requested_at);
      `);
    })().catch((error) => {
      initPromise = null;
      throw error;
    });
  }
  return initPromise;
}

async function query(sql, values = []) {
  await init();
  return pool.query(sql, values);
}

// A message is "claimed" when processing starts and marked done when it finishes.
// Returns true if this attempt should process the message: it is new, or an earlier attempt
// never finished (crash/timeout) and is older than RECLAIM_MS, so a Meta retry can succeed.
const RECLAIM_MS = Number(process.env.SEEN_RECLAIM_MS) || 60000;
async function markSeen(id) {
  if (!id) return true;
  const now = Date.now();
  const ins = await query(
    `INSERT INTO seen_messages (id, at, done) VALUES ($1, $2, FALSE) ON CONFLICT (id) DO NOTHING`,
    [id, now],
  );
  await query("DELETE FROM seen_messages WHERE at < $1", [
    now - 7 * 24 * 60 * 60 * 1000,
  ]);
  if (ins.rowCount === 1) return true;
  const re = await query(
    "UPDATE seen_messages SET at = $1 WHERE id = $2 AND done = FALSE AND at < $3",
    [now, id, now - RECLAIM_MS],
  );
  return re.rowCount === 1;
}
async function markDone(id) {
  if (id)
    await query("UPDATE seen_messages SET done = TRUE WHERE id = $1", [id]);
}

// ---- admin login protection: 10 wrong keys in 15 minutes locks that address for the rest of the window ----
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const AUTH_MAX_FAILS = 10;
async function authLocked(ip) {
  const r = (
    await query("SELECT fails, window_start FROM auth_failures WHERE ip = $1", [
      ip,
    ])
  ).rows[0];
  return (
    !!r &&
    Number(r.window_start) > Date.now() - AUTH_WINDOW_MS &&
    Number(r.fails) >= AUTH_MAX_FAILS
  );
}
async function authFailed(ip) {
  const now = Date.now();
  const cut = now - AUTH_WINDOW_MS;
  await query(
    `INSERT INTO auth_failures (ip, fails, window_start) VALUES ($1, 1, $2)
     ON CONFLICT (ip) DO UPDATE SET
       fails = CASE WHEN auth_failures.window_start > $3 THEN auth_failures.fails + 1 ELSE 1 END,
       window_start = CASE WHEN auth_failures.window_start > $3 THEN auth_failures.window_start ELSE $2 END`,
    [ip, now, cut],
  );
  await query("DELETE FROM auth_failures WHERE window_start < $1", [cut]);
}

async function getSession(phone) {
  const result = await query("SELECT data FROM sessions WHERE phone = $1", [
    phone,
  ]);
  let data = result.rows[0]?.data;
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      data = null;
    }
  }
  if (!data || typeof data !== "object" || !data.state) {
    return { state: "idle", draft: {} };
  }
  return data;
}

async function saveSession(phone, session) {
  await query(
    `INSERT INTO sessions (phone, data)
     VALUES ($1, $2)
     ON CONFLICT (phone)
     DO UPDATE SET data = EXCLUDED.data`,
    [phone, JSON.stringify(session)],
  );
}

async function addHistory(phone, role, text, keep = 6) {
  await query("INSERT INTO history (phone, role, text) VALUES ($1, $2, $3)", [
    phone,
    role,
    String(text).slice(0, 500),
  ]);

  await query(
    `DELETE FROM history
     WHERE phone = $1 AND id NOT IN (
       SELECT id FROM history
       WHERE phone = $1
       ORDER BY id DESC LIMIT $2
     )`,
    [phone, keep],
  );
}

async function getHistory(phone) {
  const result = await query(
    "SELECT role, text FROM history WHERE phone = $1 ORDER BY id",
    [phone],
  );
  return result.rows;
}

async function recordStatus(id, status) {
  await query(
    "INSERT INTO message_status (id, status, at) VALUES ($1, $2, $3)",
    [id, status, Date.now()],
  );
}

async function createOrder(o) {
  await init();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const result = await client.query(
      `INSERT INTO orders (
        phone, name, mobile, flavour, size, qty, total,
        payment_status, payment_link, order_status, delivery_status,
        required_at, receive, address, message, created_at
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,'Pending','','Confirmed',
        'Not Dispatched',$8,$9,$10,$11,$12)
      RETURNING n`,
      [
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
      ],
    );

    const n = Number(result.rows[0].n);
    const orderId = `O-${1000 + n}`;

    await client.query("UPDATE orders SET order_id = $1 WHERE n = $2", [
      orderId,
      n,
    ]);

    await client.query("COMMIT");
    const saved = await client.query(
      "SELECT * FROM orders WHERE order_id = $1",
      [orderId],
    );
    return saved.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function getOrder(orderId) {
  const result = await query("SELECT * FROM orders WHERE order_id = $1", [
    String(orderId).toUpperCase(),
  ]);
  return result.rows[0] || null;
}

async function setPaymentLink(orderId, link) {
  await query("UPDATE orders SET payment_link = $1 WHERE order_id = $2", [
    link,
    orderId,
  ]);
}

async function setPaymentStatus(orderId, status) {
  await query("UPDATE orders SET payment_status = $1 WHERE order_id = $2", [
    status,
    orderId,
  ]);
}

async function cancelOrder(orderId) {
  await query(
    `UPDATE orders
     SET order_status = 'Cancelled',
         delivery_status = 'Cancelled'
     WHERE order_id = $1`,
    [orderId],
  );
}

async function findRecentDuplicate(o) {
  const result = await query(
    `SELECT * FROM orders
     WHERE phone = $1 AND flavour = $2 AND size = $3
     AND qty = $4 AND required_at = $5
     AND order_status != 'Cancelled'
     AND created_at > $6
     LIMIT 1`,
    [
      o.phone,
      o.flavour,
      o.size,
      o.qty,
      o.required_at,
      new Date(Date.now() - 10 * 60 * 1000).toISOString(),
    ],
  );

  return result.rows[0] || null;
}

async function listCustomers() {
  const result = await query(
    `SELECT phone, MAX(name) AS name, MAX(mobile) AS mobile,
     COUNT(*) AS order_count, MAX(created_at) AS last_order_at
     FROM orders
     WHERE phone IS NOT NULL AND phone != ''
     GROUP BY phone
     ORDER BY last_order_at DESC`,
  );
  return result.rows;
}

async function touchContact(phone) {
  await query(
    `INSERT INTO contacts (phone, last_inbound_at, opted_out) VALUES ($1, $2, FALSE)
     ON CONFLICT (phone) DO UPDATE SET last_inbound_at = EXCLUDED.last_inbound_at`,
    [phone, Date.now()],
  );
}
async function getContact(phone) {
  const r = (
    await query(
      "SELECT phone, last_inbound_at, opted_out FROM contacts WHERE phone = $1",
      [phone],
    )
  ).rows[0];
  return r
    ? {
        phone: r.phone,
        lastInboundAt: Number(r.last_inbound_at) || 0,
        optedOut: !!r.opted_out,
      }
    : null;
}
async function setOptOut(phone, flag) {
  await query(
    `INSERT INTO contacts (phone, last_inbound_at, opted_out) VALUES ($1, 0, $2)
     ON CONFLICT (phone) DO UPDATE SET opted_out = EXCLUDED.opted_out`,
    [phone, !!flag],
  );
}
const ORDER_FIELDS = ["payment_status", "order_status", "delivery_status"];
async function listOrders(limit = 200) {
  const r = await query("SELECT * FROM orders ORDER BY n DESC LIMIT $1", [
    Math.min(Number(limit) || 200, 500),
  ]);
  return r.rows;
}
async function setOrderField(orderId, field, value) {
  if (!ORDER_FIELDS.includes(field)) throw new Error("Invalid field");
  const r = await query(
    `UPDATE orders SET ${field} = $1 WHERE order_id = $2 RETURNING *`,
    [String(value), orderId],
  );
  return r.rows[0] || null;
}

// ---- human handoff ----
async function openHandoff(phone, reason) {
  await query(
    `INSERT INTO handoffs (phone, status, requested_at, reason) VALUES ($1, 'open', $2, $3)
     ON CONFLICT (phone) DO UPDATE SET status = 'open', requested_at = EXCLUDED.requested_at, reason = EXCLUDED.reason`,
    [phone, Date.now(), String(reason || "").slice(0, 200)],
  );
}
async function getHandoff(phone) {
  const r = (await query("SELECT * FROM handoffs WHERE phone = $1", [phone]))
    .rows[0];
  return r
    ? {
        phone: r.phone,
        status: r.status,
        requestedAt: Number(r.requested_at) || 0,
        reason: r.reason || "",
      }
    : null;
}
async function resolveHandoff(phone) {
  await query("UPDATE handoffs SET status = 'resolved' WHERE phone = $1", [
    phone,
  ]);
}
async function listOpenHandoffs(sinceMs) {
  const r = await query(
    "SELECT * FROM handoffs WHERE status = 'open' AND requested_at > $1 ORDER BY requested_at DESC",
    [sinceMs],
  );
  return r.rows.map((x) => ({
    phone: x.phone,
    requestedAt: Number(x.requested_at) || 0,
    reason: x.reason || "",
  }));
}

// ---- full conversation log (customer, bot and admin messages) ----
const STATUS_RANK_SQL = (col) =>
  `CASE ${col} WHEN 'read' THEN 3 WHEN 'delivered' THEN 2 WHEN 'sent' THEN 1 WHEN 'failed' THEN 4 ELSE 0 END`;
async function addMessage(m) {
  const r = await query(
    `INSERT INTO messages (phone, direction, sender, text, wamid, status, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING`,
    [
      String(m.phone),
      m.direction,
      m.sender,
      String(m.text == null ? "" : m.text).slice(0, 4000),
      m.wamid || null,
      m.status || (m.direction === "in" ? "received" : "sent"),
      m.createdAt || Date.now(),
    ],
  );
  return { inserted: r.rowCount === 1 };
}
// A status can only move forward: sent -> delivered -> read. "failed" always wins.
async function updateMessageStatus(wamid, status) {
  await query(
    `UPDATE messages SET status = $1 WHERE wamid = $2 AND ${STATUS_RANK_SQL("status")} < ${STATUS_RANK_SQL("$1::text")}`,
    [status, wamid],
  );
}
async function listMessages(phone, { limit = 50, beforeId = 0 } = {}) {
  const n = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const r = beforeId
    ? await query(
        "SELECT * FROM messages WHERE phone = $1 AND id < $2 ORDER BY id DESC LIMIT $3",
        [String(phone), Number(beforeId), n],
      )
    : await query(
        "SELECT * FROM messages WHERE phone = $1 ORDER BY id DESC LIMIT $2",
        [String(phone), n],
      );
  return r.rows.reverse().map((x) => ({
    id: Number(x.id),
    direction: x.direction,
    sender: x.sender,
    text: x.text,
    status: x.status,
    wamid: x.wamid,
    createdAt: Number(x.created_at),
  }));
}

// ---- dashboard notifications (one per order: the unique key stops duplicates) ----
async function addNotification(n) {
  const r = await query(
    "INSERT INTO notifications (type, ref_id, title, body, created_at) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING",
    [
      n.type,
      String(n.refId),
      String(n.title || "").slice(0, 200),
      String(n.body || "").slice(0, 1000),
      Date.now(),
    ],
  );
  return { inserted: r.rowCount === 1 };
}
async function listNotifications(limit = 30) {
  const r = await query(
    "SELECT * FROM notifications ORDER BY id DESC LIMIT $1",
    [Math.min(Math.max(Number(limit) || 30, 1), 100)],
  );
  return r.rows.map((x) => ({
    id: Number(x.id),
    type: x.type,
    refId: x.ref_id,
    title: x.title,
    body: x.body,
    createdAt: Number(x.created_at),
    read: x.read_at != null,
  }));
}
async function countUnreadNotifications() {
  return Number(
    (
      await query(
        "SELECT COUNT(*) AS c FROM notifications WHERE read_at IS NULL",
      )
    ).rows[0].c,
  );
}
async function markNotificationsRead(ids) {
  const now = Date.now();
  if (ids === "all")
    await query("UPDATE notifications SET read_at = $1 WHERE read_at IS NULL", [
      now,
    ]);
  else if (ids.length)
    await query(
      "UPDATE notifications SET read_at = $1 WHERE id = ANY($2::bigint[]) AND read_at IS NULL",
      [now, ids.map(Number)],
    );
}

// ---- inbox: handoff conversations with last message and unread count ----
async function listHandoffs(sinceMs) {
  const r = await query(
    "SELECT * FROM handoffs WHERE requested_at > $1 ORDER BY requested_at DESC",
    [sinceMs],
  );
  return r.rows.map((x) => ({
    phone: x.phone,
    status: x.status,
    requestedAt: Number(x.requested_at) || 0,
    reason: x.reason || "",
  }));
}
async function conversationMeta(phone, sinceMs) {
  const p = String(phone);
  const last = (
    await query(
      "SELECT * FROM messages WHERE phone = $1 ORDER BY id DESC LIMIT 1",
      [p],
    )
  ).rows[0];
  const unread = (
    await query(
      "SELECT COUNT(*) AS c FROM messages WHERE phone = $1 AND direction = 'in' AND id > COALESCE((SELECT last_read_id FROM conversation_reads WHERE phone = $1), 0)",
      [p],
    )
  ).rows[0].c;
  const replied = (
    await query(
      "SELECT 1 FROM messages WHERE phone = $1 AND sender = 'admin' AND created_at >= $2 LIMIT 1",
      [p, sinceMs],
    )
  ).rows[0];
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
async function markConversationRead(phone) {
  const p = String(phone);
  const m = (
    await query(
      "SELECT COALESCE(MAX(id), 0) AS m FROM messages WHERE phone = $1",
      [p],
    )
  ).rows[0].m;
  await query(
    "INSERT INTO conversation_reads (phone, last_read_id) VALUES ($1, $2) ON CONFLICT (phone) DO UPDATE SET last_read_id = EXCLUDED.last_read_id",
    [p, m],
  );
}

// ---- cheap "did anything change?" fingerprint for dashboard polling ----
async function eventsParts() {
  const m = (
    await query("SELECT COALESCE(MAX(id), 0) AS a, COUNT(*) AS c FROM messages")
  ).rows[0];
  const st = (
    await query(
      "SELECT status, COUNT(*) AS c FROM messages WHERE direction = 'out' AND sender = 'admin' GROUP BY status ORDER BY status",
    )
  ).rows;
  const n = (
    await query(
      "SELECT COALESCE(MAX(id), 0) AS a, COUNT(*) AS u FROM notifications WHERE read_at IS NULL",
    )
  ).rows[0];
  const o = (
    await query(
      "SELECT order_status, payment_status, delivery_status, COUNT(*) AS c, MAX(n) AS m FROM orders GROUP BY 1, 2, 3 ORDER BY 1, 2, 3",
    )
  ).rows;
  const h = (
    await query(
      "SELECT COALESCE(MAX(requested_at), 0) AS a, COUNT(*) AS c, COALESCE(SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END), 0) AS o FROM handoffs",
    )
  ).rows[0];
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
    handoffs: [h.a, h.c, h.o].join("."),
  };
}

// Phones the owner has written to one-to-one recently (broadcasts are tagged differently and excluded).
async function listOwnerChatPhones(sinceMs) {
  const r = await query(
    "SELECT DISTINCT phone FROM messages WHERE direction = 'out' AND sender = 'admin' AND created_at > $1",
    [sinceMs],
  );
  return r.rows.map((x) => x.phone);
}

// Removes the dashboard copy of a chat. "clear" keeps the conversation; "delete" also forgets the request.
// Orders and the customer's STOP / 24-hour-window record are never touched.
async function clearMessages(phone) {
  await query("DELETE FROM messages WHERE phone = $1", [String(phone)]);
  await query("DELETE FROM conversation_reads WHERE phone = $1", [
    String(phone),
  ]);
}
async function deleteConversation(phone) {
  await clearMessages(phone);
  await query("DELETE FROM history WHERE phone = $1", [String(phone)]);
  await query("DELETE FROM handoffs WHERE phone = $1", [String(phone)]);
}

// A customer's orders that are still in progress. Picked-up / delivered orders are hidden (kept in the database).
async function listOrdersBetween(fromIso, toIso) {
  const r = await query(
    "SELECT * FROM orders WHERE created_at >= $1 AND created_at < $2 ORDER BY n",
    [String(fromIso), String(toIso)],
  );
  return r.rows;
}
async function listOrdersByPhone(phone, limit = 9) {
  const r = await query(
    "SELECT * FROM orders WHERE phone = $1 AND order_status != 'Completed' AND COALESCE(delivery_status, '') NOT IN ('Picked Up', 'Delivered') ORDER BY n DESC LIMIT $2",
    [String(phone), Math.min(Math.max(Number(limit) || 9, 1), 20)],
  );
  return r.rows;
}

async function healthCheck() {
  try {
    await query("SELECT 1");
    return true;
  } catch (error) {
    console.error("DATABASE HEALTH CHECK FAILED:", error.message);
    return false;
  }
}

async function close() {
  await pool.end();
  initPromise = null;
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
