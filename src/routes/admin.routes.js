const router = require("express").Router();
const crypto = require("crypto");
const { config } = require("../config/env");
const storage = require("../services/storage.service");
const whatsapp = require("../services/whatsapp.service");
const orderStatus = require("../services/orderstatus.service");
const dashboardHtml = require("../views/dashboard");
const { HANDOFF_MAX_MS } = require("../services/chatbot.service");

function safeEqual(a, b) {
  const aa = Buffer.from(String(a || ""));
  const bb = Buffer.from(String(b || ""));
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}
// Address of the caller. On Vercel the platform sets these headers itself.
function clientIp(req) {
  return (
    req.get("x-vercel-forwarded-for") ||
    (req.get("x-forwarded-for") || "").split(",")[0].trim() ||
    req.ip ||
    "unknown"
  );
}
async function authenticate(req, res, next) {
  try {
    const ip = clientIp(req);
    if (await storage.authLocked(ip)) {
      res.set("Retry-After", "900");
      return res
        .status(429)
        .json({ error: "Too many wrong keys. Try again in 15 minutes." });
    }
    if (
      !config.adminApiKey ||
      !safeEqual(req.get("x-admin-api-key"), config.adminApiKey)
    ) {
      await storage.authFailed(ip);
      return res.sendStatus(401);
    }
    next();
  } catch (e) {
    next(e);
  }
}
// The dashboard page itself holds no data; it asks for the admin key and then calls the API below.
router.get("/dashboard", (_req, res) => {
  res.set({
    "Cache-Control": "no-store",
    "Content-Security-Policy":
      "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'",
    "X-Frame-Options": "DENY",
  });
  res.type("html").send(dashboardHtml);
});
router.use(authenticate);

function phone(value) {
  let p = String(value || "").replace(/[+\s()-]/g, "");
  if (/^[6-9]\d{9}$/.test(p))
    p = (process.env.DEFAULT_COUNTRY_CODE || "91") + p; // 9876543210 -> 919876543210
  return /^\d{8,15}$/.test(p) ? p : null;
}
function validateTemplate(req, res) {
  const { templateName, language = "en_US", bodyParams = [] } = req.body || {};
  if (!/^[a-z0-9_]{1,512}$/.test(String(templateName || ""))) {
    res.status(400).json({
      error: "templateName must be a valid approved Meta template name.",
    });
    return null;
  }
  if (!/^[a-z]{2}_[A-Z]{2}$/.test(String(language))) {
    res.status(400).json({ error: "language must look like en_US." });
    return null;
  }
  if (
    !Array.isArray(bodyParams) ||
    bodyParams.length > 10 ||
    bodyParams.some((x) => typeof x !== "string" && typeof x !== "number")
  ) {
    res.status(400).json({
      error: "bodyParams must be an array of up to 10 text/number values.",
    });
    return null;
  }
  return { templateName, language, bodyParams };
}
router.get("/customers", async (_req, res, next) => {
  try {
    res.json({
      customers: await storage.listCustomers(),
      note: "Customers are derived from existing orders; this list does not prove marketing opt-in.",
    });
  } catch (error) {
    next(error);
  }
});
router.post("/messages/send", async (req, res) => {
  const t = validateTemplate(req, res);
  if (!t) return;
  const to = phone(req.body.to);
  if (!to)
    return res.status(400).json({
      error: "to must be a phone number with country code (8-15 digits).",
    });
  try {
    const result = await whatsapp.sendTemplate(
      to,
      t.templateName,
      t.language,
      t.bodyParams,
    );
    res.json({
      ok: true,
      to,
      messageId: result.messages && result.messages[0] && result.messages[0].id,
    });
  } catch (e) {
    res.status(502).json({ ok: false, to, error: e.message });
  }
});
router.post("/messages/broadcast", async (req, res) => {
  const t = validateTemplate(req, res);
  if (!t) return;
  if (
    req.body.purpose === "marketing" &&
    req.body.marketingOptInConfirmed !== true
  ) {
    return res.status(400).json({
      error:
        "Marketing broadcasts require confirmed customer opt-in. Set marketingOptInConfirmed=true only after verifying consent for every recipient.",
    });
  }
  if (!["utility", "marketing"].includes(req.body.purpose)) {
    return res
      .status(400)
      .json({ error: "purpose must be utility or marketing." });
  }
  if (
    !Array.isArray(req.body.phones) ||
    !req.body.phones.length ||
    req.body.phones.length > 100
  ) {
    return res
      .status(400)
      .json({ error: "phones must contain 1-100 recipients per request." });
  }
  const recipients = [...new Set(req.body.phones.map(phone).filter(Boolean))];
  if (!recipients.length)
    return res.status(400).json({ error: "No valid recipient phone numbers." });
  const results = [];
  // Customers who replied STOP must not receive marketing messages.
  const sendList = [];
  for (const to of recipients) {
    const c =
      req.body.purpose === "marketing" ? await storage.getContact(to) : null;
    if (c && c.optedOut)
      results.push({
        to,
        ok: false,
        skipped: true,
        error: "Customer replied STOP",
      });
    else sendList.push(to);
  }
  // Sequential sends with a small pause reduce burst traffic and simplify result reporting.
  for (const to of sendList) {
    try {
      const result = await whatsapp.sendTemplate(
        to,
        t.templateName,
        t.language,
        t.bodyParams,
        { sender: "broadcast" },
      );
      results.push({
        to,
        ok: true,
        messageId:
          result.messages && result.messages[0] && result.messages[0].id,
      });
    } catch (e) {
      results.push({ to, ok: false, error: e.message });
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  const sent = results.filter((x) => x.ok).length;
  res.status(200).json({
    total: results.length,
    sent,
    skipped: results.filter((x) => x.skipped).length,
    failed: results.filter((x) => !x.ok && !x.skipped).length,
    results,
  });
});

// ---------------- Dashboard API ----------------
router.get("/orders", async (_req, res, next) => {
  try {
    res.json({
      orders: await storage.listOrders(300),
      businessName: config.businessName,
    });
  } catch (e) {
    next(e);
  }
});

// Fixed set of actions so the page can never write arbitrary values.
const ACTIONS = {
  paid: (o) => [["payment_status", "Paid"]],
  preparing: (o) => [["order_status", "Preparing"]],
  ready: (o) => [["order_status", "Ready"]],
  dispatched: (o) => [["delivery_status", "Dispatched"]],
  completed: (o) => [
    ["order_status", "Completed"],
    ["delivery_status", o.receive === "Delivery" ? "Delivered" : "Picked Up"],
  ],
  cancelled: (o) => [
    ["order_status", "Cancelled"],
    ["delivery_status", "Cancelled"],
  ],
};
router.post("/orders/:id/action", async (req, res, next) => {
  try {
    const id = String(req.params.id || "").toUpperCase();
    const fn = ACTIONS[String((req.body || {}).action || "")];
    if (!fn) return res.status(400).json({ error: "Unknown action." });
    const order = await storage.getOrder(id);
    if (!order) return res.status(404).json({ error: "Order not found." });
    let updated = order;
    const changes = fn(order);
    const changed = changes.some(([field, value]) => order[field] !== value);
    for (const [field, value] of changes)
      updated = await storage.setOrderField(id, field, value);
    // Tell the customer only when something really changed (a double click sends nothing twice).
    const customerNotified = changed
      ? await orderStatus.notifyCustomer(String(req.body.action), updated)
      : "unchanged";
    res.json({ ok: true, order: updated, customerNotified });
  } catch (e) {
    next(e);
  }
});

// ---------------- Message a customer ----------------
const WINDOW_MS = 23 * 60 * 60 * 1000; // 1 hour safety margin
async function contactState(to) {
  const c = await storage.getContact(to);
  return {
    optedOut: !!(c && c.optedOut),
    windowOpen: !!(
      c &&
      c.lastInboundAt &&
      Date.now() - c.lastInboundAt < WINDOW_MS
    ),
  };
}
router.get("/contact/:phone", async (req, res, next) => {
  try {
    const to = phone(req.params.phone);
    if (!to) return res.status(400).json({ error: "Invalid phone number." });
    res.json(await contactState(to));
  } catch (e) {
    next(e);
  }
});
router.post("/messages/customer", async (req, res) => {
  const to = phone((req.body || {}).to);
  const text = String((req.body || {}).text || "").trim();
  if (!to)
    return res
      .status(400)
      .json({ error: "to must be a phone number with country code." });
  if (!text || text.length > 900)
    return res
      .status(400)
      .json({ error: "Message must be 1 to 900 characters." });
  try {
    const st = await contactState(to);
    if (st.optedOut)
      return res.status(403).json({
        error: "This customer replied STOP and must not be messaged.",
      });
    if (st.windowOpen) {
      const r = await whatsapp.sendReply(to, text, { sender: "admin" });
      return res.json({
        ok: true,
        mode: "free",
        messageId: r.messages && r.messages[0] && r.messages[0].id,
      });
    }
    // Template variables cannot contain line breaks, tabs or long runs of spaces.
    const clean = text
      .replace(/\s*[\r\n\t]+\s*/g, " ")
      .replace(/ {4,}/g, "   ");
    const r = await whatsapp.sendTemplate(
      to,
      "business_first_contact",
      "en_US",
      [config.businessName, clean],
    );
    res.json({
      ok: true,
      mode: "template",
      messageId: r.messages && r.messages[0] && r.messages[0].id,
    });
  } catch (e) {
    res.status(502).json({ ok: false, error: e.message });
  }
});

// ---------------- Human handoff ----------------
router.get("/handoffs", async (_req, res, next) => {
  try {
    const open = await storage.listOpenHandoffs(Date.now() - HANDOFF_MAX_MS);
    const orders = await storage.listOrders(300);
    const handoffs = [];
    for (const h of open) {
      const history = await storage.getHistory(h.phone);
      const order = orders.find((o) => o.phone === h.phone);
      handoffs.push({
        ...h,
        name: order ? order.name : "",
        messages: history
          .filter((m) => m.role === "user")
          .slice(-4)
          .map((m) => m.text),
      });
    }
    res.json({ handoffs });
  } catch (e) {
    next(e);
  }
});
router.post("/handoffs/:phone/resolve", async (req, res, next) => {
  try {
    const to = phone(req.params.phone);
    if (!to) return res.status(400).json({ error: "Invalid phone number." });
    await storage.resolveHandoff(to);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

// Full conversation with one customer, oldest first. ?limit=50 (max 200) &before=<message id> to page back.
router.get("/conversations/:phone/messages", async (req, res, next) => {
  try {
    const to = phone(req.params.phone);
    if (!to) return res.status(400).json({ error: "Invalid phone number." });
    const messages = await storage.listMessages(to, {
      limit: req.query.limit,
      beforeId: req.query.before,
    });
    res.json({ phone: to, messages });
  } catch (e) {
    next(e);
  }
});

// ---------------- Inbox (human assistance conversations) ----------------
const INBOX_WINDOW_MS = 7 * 24 * 60 * 60 * 1000; // resolved chats stay visible for 7 days
router.get("/inbox", async (_req, res, next) => {
  try {
    const hs = await storage.listHandoffs(Date.now() - INBOX_WINDOW_MS);
    const orders = await storage.listOrders(300);
    const conversations = [];
    for (const h of hs.slice(0, 50)) {
      const meta = await storage.conversationMeta(h.phone, h.requestedAt);
      const order = orders.find((o) => o.phone === h.phone);
      conversations.push({
        phone: h.phone,
        name: order ? order.name : "",
        reason: h.reason,
        requestedAt: h.requestedAt,
        // Pending = waiting for the first reply, Active = you replied, Resolved = closed.
        status:
          h.status !== "open"
            ? "resolved"
            : meta.adminReplied
              ? "active"
              : "pending",
        lastMessage: meta.last,
        unread: meta.unread,
      });
    }
    // Chats the owner started (first message from the dashboard) that have no handoff.
    const known = new Set(conversations.map((c) => c.phone));
    for (const p of (
      await storage.listOwnerChatPhones(Date.now() - INBOX_WINDOW_MS)
    ).slice(0, 50)) {
      if (known.has(p)) continue;
      const meta = await storage.conversationMeta(p, 0);
      const order = orders.find((o) => o.phone === p);
      conversations.push({
        phone: p,
        name: order ? order.name : "",
        reason: "",
        requestedAt: meta.last ? meta.last.createdAt : 0,
        status: "active",
        kind: "owner",
        lastMessage: meta.last,
        unread: meta.unread,
      });
    }
    const rank = { pending: 0, active: 1, resolved: 2 };
    conversations.sort(
      (a, b) =>
        rank[a.status] - rank[b.status] ||
        ((b.lastMessage && b.lastMessage.createdAt) || b.requestedAt) -
          ((a.lastMessage && a.lastMessage.createdAt) || a.requestedAt),
    );
    const counts = { pending: 0, active: 0, resolved: 0 };
    for (const c of conversations) counts[c.status]++;
    const want = String(_req.query.status || "");
    res.json({
      conversations:
        counts[want] === undefined
          ? conversations
          : conversations.filter((c) => c.status === want),
      counts,
      unreadTotal: conversations.reduce((n, c) => n + c.unread, 0),
    });
  } catch (e) {
    next(e);
  }
});
router.post("/conversations/:phone/read", async (req, res, next) => {
  try {
    const to = phone(req.params.phone);
    if (!to) return res.status(400).json({ error: "Invalid phone number." });
    await storage.markConversationRead(to);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});
router.post("/handoffs/:phone/reopen", async (req, res, next) => {
  try {
    const to = phone(req.params.phone);
    if (!to) return res.status(400).json({ error: "Invalid phone number." });
    await storage.openHandoff(to, "Reopened from the dashboard");
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

// ---------------- Notifications (new orders) ----------------
router.get("/notifications", async (req, res, next) => {
  try {
    res.json({
      notifications: await storage.listNotifications(req.query.limit),
      unread: await storage.countUnreadNotifications(),
    });
  } catch (e) {
    next(e);
  }
});
router.post("/notifications/read", async (req, res, next) => {
  try {
    const b = req.body || {};
    if (b.all === true) await storage.markNotificationsRead("all");
    else if (
      Array.isArray(b.ids) &&
      b.ids.length <= 100 &&
      b.ids.every((i) => Number.isInteger(i))
    )
      await storage.markNotificationsRead(b.ids);
    else
      return res
        .status(400)
        .json({ error: "Send { all: true } or { ids: [numbers] }." });
    res.json({ ok: true, unread: await storage.countUnreadNotifications() });
  } catch (e) {
    next(e);
  }
});

// ---------------- Live updates: one tiny request tells the page what changed ----------------
router.get("/events", async (req, res, next) => {
  try {
    const parts = await storage.eventsParts();
    const token = [
      parts.messages,
      parts.notifications,
      parts.orders,
      parts.handoffs,
    ].join("|");
    res.set("Cache-Control", "no-store");
    res.json({
      token,
      changed: String(req.query.since || "") !== token,
      parts,
    });
  } catch (e) {
    next(e);
  }
});

// ---------------- First message (fills the approved template) ----------------
router.post("/messages/first", async (req, res) => {
  const b = req.body || {};
  const to = phone(b.to);
  const businessName = String(b.businessName || config.businessName)
    .replace(/\s+/g, " ")
    .trim();
  // Template variables cannot contain line breaks, tabs or long runs of spaces.
  const message = String(b.message || "")
    .replace(/\s*[\r\n\t]+\s*/g, " ")
    .replace(/ {4,}/g, "   ")
    .trim();
  if (!to)
    return res
      .status(400)
      .json({ error: "to must be a phone number with country code." });
  if (!businessName || businessName.length > 60)
    return res
      .status(400)
      .json({ error: "Business name must be 1 to 60 characters." });
  if (!message || message.length > 600)
    return res
      .status(400)
      .json({ error: "Message must be 1 to 600 characters." });
  try {
    const st = await contactState(to);
    if (st.optedOut)
      return res
        .status(403)
        .json({
          error: "This customer replied STOP and must not be messaged.",
        });
    const r = await whatsapp.sendTemplate(
      to,
      "business_first_contact",
      "en_US",
      [businessName, message],
    );
    res.json({
      ok: true,
      to,
      messageId: r.messages && r.messages[0] && r.messages[0].id,
    });
  } catch (e) {
    res.status(502).json({ ok: false, error: e.message });
  }
});

// ---------------- Clear / delete a chat (dashboard copy only) ----------------
router.post("/conversations/:phone/clear", async (req, res, next) => {
  try {
    const to = phone(req.params.phone);
    if (!to) return res.status(400).json({ error: "Invalid phone number." });
    await storage.clearMessages(to);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});
router.post("/conversations/:phone/delete", async (req, res, next) => {
  try {
    const to = phone(req.params.phone);
    if (!to) return res.status(400).json({ error: "Invalid phone number." });
    await storage.deleteConversation(to);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
