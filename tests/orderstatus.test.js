require("./helpers"); // sets test env vars
process.env.ADMIN_API_KEY = "test-admin-key";
const test = require("node:test");
const assert = require("node:assert");
const storage = require("../src/services/storage.service");
const { createApp } = require("../src/server");
storage.init(":memory:");

let server, base, n = 0, failNext = false;
const realFetch = global.fetch;
test.before(async () => {
  await new Promise((r) => { server = createApp().listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
  global.fetch = async (url, opts) => {
    if (String(url).startsWith(base)) return realFetch(url, opts);
    if (failNext) { failNext = false; return { ok: false, status: 400, json: async () => ({ error: { message: "bad" } }), text: async () => "bad" }; }
    return { ok: true, status: 200, json: async () => ({ messages: [{ id: `wamid.os.${++n}` }] }), text: async () => "" };
  };
});
test.after(() => { global.fetch = realFetch; server.close(); });
const act = (id, action) =>
  realFetch(`${base}/admin/orders/${id}/action`, { method: "POST", headers: { "x-admin-api-key": "test-admin-key", "Content-Type": "application/json" }, body: JSON.stringify({ action }) }).then((r) => r.json());
const mk = (phone, receive = "Pickup") =>
  storage.createOrder({ phone, name: "Asha", mobile: "9000000000", flavour: "Choco", size: "1 kg", qty: 1, total: 900, required_at: "2026-12-01 10:00", receive, address: "", message: "" });
const texts = async (phone) => (await storage.listMessages(phone)).filter((m) => m.direction === "out").map((m) => m.text);

test("each status change messages the customer once", async () => {
  await storage.touchContact("919100000001");
  const o = await mk("919100000001");
  let r = await act(o.order_id, "paid");
  assert.equal(r.customerNotified, "sent");
  assert.match((await texts("919100000001")).pop(), /Payment received for order O-\d+ \(Rs 900\)/);
  r = await act(o.order_id, "paid"); // double click
  assert.equal(r.customerNotified, "unchanged");
  assert.equal((await texts("919100000001")).length, 1);
  assert.equal((await act(o.order_id, "ready")).customerNotified, "sent");
  assert.match((await texts("919100000001")).pop(), /ready for pickup/);
});

test("delivery orders get delivery wording", async () => {
  await storage.touchContact("919100000002");
  const o = await mk("919100000002", "Delivery");
  await act(o.order_id, "dispatched");
  await act(o.order_id, "completed");
  const t = await texts("919100000002");
  assert.match(t[0], /on its way/);
  assert.match(t[1], /delivered/);
});

test("no message when the 24h window is closed, the customer opted out, or WhatsApp fails", async () => {
  const o1 = await mk("919100000003"); // never wrote to the bot: window closed
  assert.equal((await act(o1.order_id, "preparing")).customerNotified, "window_closed");

  await storage.touchContact("919100000004"); await storage.setOptOut("919100000004", true);
  const o2 = await mk("919100000004");
  assert.equal((await act(o2.order_id, "preparing")).customerNotified, "opted_out");

  await storage.touchContact("919100000005");
  const o3 = await mk("919100000005");
  failNext = true;
  const r = await act(o3.order_id, "preparing");
  assert.equal(r.ok, true); // the order change still succeeds
  assert.equal(r.customerNotified, "failed");
  assert.equal(r.order.order_status, "Preparing");
});