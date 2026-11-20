const { textPayload } = require("./helpers"); // sets test env vars
process.env.ADMIN_API_KEY = "test-admin-key";
const test = require("node:test");
const assert = require("node:assert");
const storage = require("../src/services/storage.service");
const { createApp } = require("../src/server");
storage.init(":memory:");

let server, base;
const realFetch = global.fetch;
let n = 0;
test.before(async () => {
  await new Promise((r) => { server = createApp().listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
  global.fetch = async (url, opts) => {
    if (String(url).startsWith(base)) return realFetch(url, opts);
    return { ok: true, status: 200, json: async () => ({ messages: [{ id: `wamid.t${++n}` }] }), text: async () => "" };
  };
});
test.after(() => { global.fetch = realFetch; server.close(); });
const admin = (path, opts = {}) =>
  realFetch(`${base}${path}`, { ...opts, headers: { "x-admin-api-key": "test-admin-key", "Content-Type": "application/json" } });
const P = "917000000001";

test("inbox endpoints need the admin key", async () => {
  for (const path of ["/admin/inbox", "/admin/notifications"]) assert.equal((await realFetch(base + path)).status, 401);
});

test("handoff lifecycle: pending -> active -> resolved -> reopened", async () => {
  await storage.touchContact(P);
  await storage.openHandoff(P, "Customer asked for human");
  await storage.addMessage({ phone: P, direction: "in", sender: "customer", text: "need help", wamid: "in1" });

  let r = await (await admin("/admin/inbox")).json();
  let c = r.conversations.find((x) => x.phone === P);
  assert.equal(c.status, "pending");
  assert.equal(c.unread, 1);
  assert.deepEqual(r.counts, { pending: 1, active: 0, resolved: 0 });

  assert.equal((await admin(`/admin/conversations/${P}/read`, { method: "POST", body: "{}" })).status, 200);
  c = (await (await admin("/admin/inbox")).json()).conversations.find((x) => x.phone === P);
  assert.equal(c.unread, 0);

  await admin("/admin/messages/customer", { method: "POST", body: JSON.stringify({ to: P, text: "Sure, how can I help?" }) });
  r = await (await admin("/admin/inbox")).json();
  assert.equal(r.conversations.find((x) => x.phone === P).status, "active");

  await admin(`/admin/handoffs/${P}/resolve`, { method: "POST", body: "{}" });
  r = await (await admin("/admin/inbox")).json();
  assert.equal(r.conversations.find((x) => x.phone === P).status, "resolved");
  assert.equal((await (await admin("/admin/inbox?status=active")).json()).conversations.length, 0);
  assert.equal((await (await admin("/admin/inbox?status=resolved")).json()).conversations.length, 1);

  await admin(`/admin/handoffs/${P}/reopen`, { method: "POST", body: "{}" });
  r = await (await admin("/admin/inbox")).json();
  assert.equal(r.conversations.find((x) => x.phone === P).status, "pending");
  assert.equal((await storage.getHandoff(P)).status, "open");
});

test("reopen and read reject bad phone numbers", async () => {
  assert.equal((await admin("/admin/handoffs/abc/reopen", { method: "POST", body: "{}" })).status, 400);
  assert.equal((await admin("/admin/conversations/abc/read", { method: "POST", body: "{}" })).status, 400);
});

test("notifications API: list, validation, mark read", async () => {
  await storage.addNotification({ type: "new_order", refId: "O-9", title: "New order O-9", body: "x" });
  let r = await (await admin("/admin/notifications")).json();
  assert.equal(r.unread, 1);
  assert.equal((await admin("/admin/notifications/read", { method: "POST", body: JSON.stringify({ ids: ["x"] }) })).status, 400);
  assert.equal((await admin("/admin/notifications/read", { method: "POST", body: "{}" })).status, 400);
  await admin("/admin/notifications/read", { method: "POST", body: JSON.stringify({ all: true }) });
  r = await (await admin("/admin/notifications")).json();
  assert.equal(r.unread, 0);
});

test("events: token changes only when something changed", async () => {
  const a = await (await admin("/admin/events")).json();
  assert.equal(a.changed, true); // no "since" given
  const same = await (await admin(`/admin/events?since=${encodeURIComponent(a.token)}`)).json();
  assert.equal(same.changed, false);

  await storage.addMessage({ phone: P, direction: "in", sender: "customer", text: "new message", wamid: "ev1" });
  let b = await (await admin(`/admin/events?since=${encodeURIComponent(a.token)}`)).json();
  assert.equal(b.changed, true);
  assert.notEqual(b.parts.messages, a.parts.messages);
  assert.equal(b.parts.orders, a.parts.orders);

  await storage.addNotification({ type: "new_order", refId: "O-77", title: "t", body: "b" });
  const c = await (await admin(`/admin/events?since=${encodeURIComponent(b.token)}`)).json();
  assert.notEqual(c.parts.notifications, b.parts.notifications);

  await storage.resolveHandoff(P);
  const d = await (await admin(`/admin/events?since=${encodeURIComponent(c.token)}`)).json();
  assert.notEqual(d.parts.handoffs, c.parts.handoffs);

  assert.equal((await realFetch(`${base}/admin/events`)).status, 401);
});