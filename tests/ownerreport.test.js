require("./helpers");
process.env.OWNER_PHONE = "9876543210";
const test = require("node:test");
const assert = require("node:assert");
const storage = require("../src/services/storage.service");
const bot = require("../src/services/chatbot.service");
const owner = require("../src/services/owner.service");
storage.init(":memory:");

const OWNER = "919876543210";
const mk = async (pay, cancel) => {
  const o = await storage.createOrder({ phone: "919111111111", name: "A", mobile: "9", flavour: "Vanilla", size: "1kg", qty: 1, total: 400, required_at: "x" + Math.random(), receive: "Pickup" });
  if (pay) await storage.setPaymentStatus(o.order_id, "Paid");
  if (cancel) await storage.cancelOrder(o.order_id);
  return o;
};

test("parse understands natural phrases", () => {
  assert.equal(owner.parse("Total orders today"), "today");
  assert.equal(owner.parse("earnings this month?"), "month");
  assert.equal(owner.parse("how many cancelled"), "cancelled");
  assert.equal(owner.parse("cancel"), null);
  assert.equal(owner.parse("place an order"), null);
});

test("owner gets the report", async () => {
  await mk(true); await mk(false); const c = await mk(true, true);
  const r = await bot.handle(OWNER, "today");
  assert.match(r, /Total orders: 3/);
  assert.match(r, /Total earnings: ₹400/);
  assert.match(await bot.handle(OWNER, "cancelled orders"), new RegExp(c.order_id));
});

test("anyone else never gets reports", async () => {
  const r = await bot.handle("919222222222", "today");
  assert.doesNotMatch(r, /Total earnings|Total orders/);
});