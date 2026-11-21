require("./helpers"); // sets test env vars
process.env.ADMIN_API_KEY = "test-admin-key";
const test = require("node:test");
const assert = require("node:assert");
const storage = require("../src/services/storage.service");
const { createApp } = require("../src/server");
storage.init(":memory:");

let server, base, n = 0, sentTo = [];
const realFetch = global.fetch;
test.before(async () => {
  await new Promise((r) => { server = createApp().listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
  global.fetch = async (url, opts) => {
    if (String(url).startsWith(base)) return realFetch(url, opts);
    sentTo.push(JSON.parse(opts.body));
    return { ok: true, status: 200, json: async () => ({ messages: [{ id: `wamid.oc.${++n}` }] }), text: async () => "" };
  };
});
test.after(() => { global.fetch = realFetch; server.close(); });
const admin = (path, opts = {}) => realFetch(`${base}${path}`, { ...opts, headers: { "x-admin-api-key": "test-admin-key", "Content-Type": "application/json" } });

test("first message to a new 10-digit number: country code added, template used, chat appears in the inbox", async () => {
  const r = await (await admin("/admin/messages/customer", { method: "POST", body: JSON.stringify({ to: "98765 43210", text: "Hi! Your cake is ready to order." }) })).json();
  assert.equal(r.ok, true);
  assert.equal(r.mode, "template");
  assert.equal(sentTo.at(-1).to, "919876543210");
  assert.equal(sentTo.at(-1).template.name, "business_first_contact");

  const inbox = await (await admin("/admin/inbox")).json();
  const c = inbox.conversations.find((x) => x.phone === "919876543210");
  assert.ok(c, "owner-started chat is listed");
  assert.equal(c.kind, "owner");
  assert.equal(c.status, "active");
  assert.match(c.lastMessage.text, /cake is ready/);
});

test("a customer reply to an owner-started chat shows as unread", async () => {
  await storage.addMessage({ phone: "919876543210", direction: "in", sender: "customer", text: "Yes please", wamid: "oc-in1" });
  const c = (await (await admin("/admin/inbox")).json()).conversations.find((x) => x.phone === "919876543210");
  assert.equal(c.unread, 1);
});

test("broadcast messages do not fill the inbox", async () => {
  await storage.addMessage({ phone: "919111111111", direction: "out", sender: "broadcast", text: "Diwali offer", wamid: "oc-b1" });
  const inbox = await (await admin("/admin/inbox")).json();
  assert.ok(!inbox.conversations.some((x) => x.phone === "919111111111"));
});

test("invalid numbers are rejected", async () => {
  assert.equal((await admin("/admin/messages/customer", { method: "POST", body: JSON.stringify({ to: "12345", text: "hi" }) })).status, 400);
});