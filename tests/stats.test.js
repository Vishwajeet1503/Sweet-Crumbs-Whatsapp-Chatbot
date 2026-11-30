require("./helpers");
const test = require("node:test");
const assert = require("node:assert");
const storage = require("../src/services/storage.service");
const stats = require("../src/services/stats.service");
storage.init(":memory:");

test("period: IST day boundaries", () => {
  const now = Date.parse("2026-11-30T20:00:00Z"); // 01:30 on 1 Dec in India
  const p = stats.period("today", now, 330);
  assert.equal(p.fromIso, "2026-11-30T18:30:00.000Z");
  assert.equal(p.toIso, "2026-12-01T18:30:00.000Z");
  assert.equal(stats.period("month", now, 330).fromIso, "2026-11-30T18:30:00.000Z");
});

test("summarize: earnings count only paid, non-cancelled orders", () => {
  const s = stats.summarize([
    { order_status: "Confirmed", payment_status: "Paid", total: 500 },
    { order_status: "Confirmed", payment_status: "Pending", total: 300 },
    { order_status: "Cancelled", payment_status: "Paid", total: 900 },
  ]);
  assert.deepEqual(s, { total: 3, cancelled: 1, paid: 1, earnings: 500, pendingPay: 1, pendingAmount: 300 });
});

test("report today reads real orders from the database", async () => {
  const o = await storage.createOrder({ phone: "919000000001", name: "A", mobile: "9", flavour: "Vanilla", size: "1kg", qty: 1, total: 700, required_at: "x", receive: "Pickup" });
  await storage.setPaymentStatus(o.order_id, "Paid");
  const r = await stats.report("today");
  assert.match(r.text, /Total orders: 1/);
  assert.match(r.text, /Total earnings: ₹700/);
});