const { sign, textPayload, mockFetch } = require("./helpers"); // sets test env vars
process.env.ADMIN_API_KEY = "test-admin-key";
const test = require("node:test");
const assert = require("node:assert");
const storage = require("../src/services/storage.service");
const { createApp } = require("../src/server");
storage.init(":memory:");

let server, base;
mockFetch();
// The shared mock returns the same WhatsApp id for every send; real ones are unique, so make them unique here.
const mocked = global.fetch;
let seq = 0;
global.fetch = async (url, opts) => {
  const r = await mocked(url, opts);
  if (String(url).includes("graph.facebook.com") && r && r.json) {
    const id = `wamid.inb.${++seq}`;
    return { ok: r.ok, status: r.status, text: r.text, json: async () => ({ messages: [{ id }] }) };
  }
  return r;
};
test.before(async () => {
  await new Promise((r) => { server = createApp().listen(0, r); });
  base = `http://localhost:${server.address().port}`;
});
test.after(() => server.close());

const admin = (path, opts = {}) =>
  fetch(`${base}${path}`, { ...opts, headers: { "x-admin-api-key": "test-admin-key", "Content-Type": "application/json", ...(opts.headers || {}) } });
async function say(from, text, id) {
  const body = JSON.stringify(textPayload(from, text, id));
  await fetch(`${base}/webhook`, { method: "POST", headers: { "Content-Type": "application/json", "X-Hub-Signature-256": sign(body) }, body });
}
const inbox = async () => (await admin("/admin/inbox")).json();

test("inbox and notification routes need the admin key", async () => {
  for (const p of ["/admin/inbox", "/admin/notifications"]) assert.equal((await fetch(base + p)).status, 401);
});

test("human request -> Pending with unread -> Active after reply -> read -> Resolved -> Reopened", async () => {
  await say("917000000001", "human", "wamid.inb1");
  let c = (await inbox()).conversations.find((x) => x.phone === "917000000001");
  assert.equal(c.status, "pending");
  assert.ok(c.unread >= 1);

  const r = await admin("/admin/messages/customer", { method: "POST", body: JSON.stringify({ to: "917000000001", text: "Hello, how can I help?" }) });
  assert.equal(r.status, 200);
  c = (await inbox()).conversations.find((x) => x.phone === "917000000001");
  assert.equal(c.status, "active");
  assert.equal(c.lastMessage.sender, "admin");

  assert.equal((await admin("/admin/conversations/917000000001/read", { method: "POST", body: "{}" })).status, 200);
  c = (await inbox()).conversations.find((x) => x.phone === "917000000001");
  assert.equal(c.unread, 0);

  await admin("/admin/handoffs/917000000001/resolve", { method: "POST", body: "{}" });
  c = (await inbox()).conversations.find((x) => x.phone === "917000000001");
  assert.equal(c.status, "resolved");

  await admin("/admin/handoffs/917000000001/reopen", { method: "POST", body: "{}" });
  c = (await inbox()).conversations.find((x) => x.phone === "917000000001");
  assert.notEqual(c.status, "resolved");
});

test("bad phone numbers are rejected", async () => {
  assert.equal((await admin("/admin/conversations/abc/read", { method: "POST", body: "{}" })).status, 400);
  assert.equal((await admin("/admin/handoffs/abc/reopen", { method: "POST", body: "{}" })).status, 400);
});

test("notifications: list, validate, mark read", async () => {
  await storage.addNotification({ type: "new_order", refId: "O-9001", title: "New order O-9001", body: "x" });
  let r = await (await admin("/admin/notifications")).json();
  assert.equal(r.unread, 1);
  assert.equal((await admin("/admin/notifications/read", { method: "POST", body: JSON.stringify({ ids: ["x"] }) })).status, 400);
  assert.equal((await admin("/admin/notifications/read", { method: "POST", body: "{}" })).status, 400);
  const ok = await (await admin("/admin/notifications/read", { method: "POST", body: JSON.stringify({ all: true }) })).json();
  assert.equal(ok.unread, 0);
});