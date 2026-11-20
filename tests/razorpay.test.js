process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_test";
require("./helpers"); // sets test env vars
const test = require("node:test");
const assert = require("node:assert");
const crypto = require("crypto");
const storage = require("../src/services/storage.service");
const { createApp } = require("../src/server");
storage.init(":memory:");

let server, base, n = 0;
const realFetch = global.fetch;
test.before(async () => {
  await new Promise((r) => { server = createApp().listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
  global.fetch = async (url, opts) => {
    if (String(url).startsWith(base)) return realFetch(url, opts);
    return { ok: true, status: 200, json: async () => ({ messages: [{ id: `wamid.rz.${++n}` }] }), text: async () => "" };
  };
});
test.after(() => { global.fetch = realFetch; server.close(); });

const mk = (phone, total = 900) =>
  storage.createOrder({ phone, name: "Asha", mobile: "9000000000", flavour: "Choco", size: "1 kg", qty: 1, total, required_at: "2026-12-01 10:00", receive: "Pickup", address: "", message: "" });
const event = (order, paise, payId = "pay_1", name = "payment_link.paid") => ({
  event: name,
  payload: {
    payment_link: { entity: { id: "plink_1", reference_id: `${order.order_id}-abc12`, amount_paid: paise, status: "paid" } },
    payment: { entity: { id: payId, amount: paise } },
  },
});
const post = (body, secret = "whsec_test", raw = JSON.stringify(body)) =>
  realFetch(`${base}/razorpay/webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Razorpay-Signature": crypto.createHmac("sha256", secret).update(raw).digest("hex") },
    body: raw,
  });

test("a bad or missing signature is rejected and changes nothing", async () => {
  const o = await mk("919200000001");
  assert.equal((await post(event(o, 90000), "wrong-secret")).status, 401);
  assert.equal((await realFetch(`${base}/razorpay/webhook`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).status, 401);
  assert.equal((await storage.getOrder(o.order_id)).payment_status, "Pending");
});

test("a valid payment marks the order Paid, notifies the owner and the customer", async () => {
  await storage.touchContact("919200000002");
  const o = await mk("919200000002");
  const r = await (await post(event(o, 90000, "pay_A"))).json();
  assert.equal(r.ok, true);
  assert.equal((await storage.getOrder(o.order_id)).payment_status, "Paid");
  assert.equal(r.customerNotified, "sent");
  const list = await storage.listNotifications();
  assert.ok(list.some((x) => x.type === "payment" && x.title.includes(o.order_id)));
});

test("a retried webhook does not duplicate anything", async () => {
  await storage.touchContact("919200000003");
  const o = await mk("919200000003");
  await post(event(o, 90000, "pay_B"));
  const before = (await storage.listMessages("919200000003")).length;
  const count = (await storage.listNotifications(100)).length;
  const again = await (await post(event(o, 90000, "pay_B"))).json();
  assert.equal(again.ignored, "already_paid");
  assert.equal((await storage.listMessages("919200000003")).length, before);
  assert.equal((await storage.listNotifications(100)).length, count);
});

test("a wrong amount is flagged, not marked paid; unknown orders and events get 200", async () => {
  const o = await mk("919200000004", 900);
  const r = await (await post(event(o, 5000, "pay_C"))).json();
  assert.equal(r.ignored, "amount_mismatch");
  assert.equal((await storage.getOrder(o.order_id)).payment_status, "Pending");
  assert.ok((await storage.listNotifications(100)).some((x) => x.type === "payment_mismatch"));
  assert.equal((await (await post(event({ order_id: "O-99999" }, 100))).json()).ignored, "order_not_found");
  assert.equal((await (await post({ event: "payment.failed" })).json()).ignored, "payment.failed");
});