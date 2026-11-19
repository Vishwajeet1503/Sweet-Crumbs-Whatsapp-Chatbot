require("./helpers");
const test = require("node:test");
const assert = require("node:assert");
const storage = require("../src/services/storage.service");
const bot = require("../src/services/chatbot.service");
storage.init(":memory:");

const P = "919876543210";
const say = (t, p = P) => bot.handle(p, t);

test("main menu shows Order now and Other Services buttons", async () => {
  const r = await say("Hi");
  assert.match(r, /\[BUTTONS: Order now \| Other Services\]/);
});

test("Order now starts cake ordering", async () => {
  const r = await say("Order now");
  assert.match(r, /Which cake would you like/);
});

test("Other Services opens service list", async () => {
  const r = await say("Other Services");
  assert.match(r, /\[LIST: View Services/);
  assert.match(r, /Browse Cakes/);
  assert.match(r, /Track My Order/);
});
test("prices come from catalogue", async () => {
  assert.match(
    await say("Check Prices"),
    /Chocolate Truffle: 250g ₹250, 500g ₹450, 1kg ₹850/,
  );
});
test("past date rejected", async () => {
  assert.equal(await say("I need it on 01/01/2020"), bot.PAST_DATE);
});

test("unclear text -> not sure reply with buttons", async () => {
  const r = await say("asdf qwerty", "919876543211");

  assert.match(r, /not sure I follow/);
  assert.match(r, /\[BUTTONS: Main menu \| Talk to Shop Owner\]/);
});

test("HUMAN does not falsely claim notification", async () => {
  const r = await say("HUMAN");
  assert.match(r, /sent your request to the shop owner/);
});
test("quantity above 10 rejected", async () => {
  await say("Place an Order");
  await say("Vanilla");
  await say("1kg");
  assert.match(await say("50"), /1 to 10/);
  assert.match(await say("CANCEL"), /Okay, cancelled/);
});

test("full order, duplicate guard, track, invoice, cancel", async () => {
  await say("Place an Order");
  await say("Black Forest");
  await say("500g");
  await say("2");
  await say("Asha");
  await say("9876543210");
  assert.match(await say("1/1/2020"), /passed/);
  await say("25/12/2099");
  assert.match(await say("5:30"), /AM or PM/);
  await say("PM");
  await say("Delivery");
  await say("12 MG Road, Pune 411001");
  const sum = await say("Happy Birthday");
  assert.match(sum, /Total: ₹800/);
  assert.match(sum, /\[BUTTONS: Yes, confirm \| Back \| Cancel\]/);
  const done = await say("Yes, confirm");
  assert.match(done, /Order ID is O-1001/);
  assert.match(done, /example\.com\/test-payment\/O-1001/);

  // duplicate order is blocked
  await say("Place an Order");
  await say("Black Forest");
  await say("500g");
  await say("2");
  await say("Asha");
  await say("9876543210");
  await say("25/12/2099");
  await say("5:30 PM");
  await say("Pickup");
  await say("Skip");
  assert.match(await say("Yes, confirm"), /already placed as O-1001/);

  // wrong mobile reveals nothing
  await say("Track My Order");
  await say("O-1001");
  assert.match(await say("9000000000"), /couldn't find/);
  // right mobile
  await say("Track My Order");
  await say("O-1001");
  const tr = await say("9876543210");
  assert.match(tr, /Payment: Pending/);
  assert.match(tr, /Cancel this order/);
  assert.match(await say("Cancel this order"), /Yes, cancel it/);
  assert.match(await say("Yes, cancel it"), /cancelled/);
  assert.equal(storage.getOrder("O-1001").order_status, "Cancelled");

  await say("Request an Invoice");
  await say("O-1001");
  assert.match(await say("9876543210"), /INVOICE O-1001/);
});

test("paid order cannot be cancelled", async () => {
  storage.setPaymentStatus("O-1001", "Paid");
  await say("Track My Order");
  await say("O-1001");
  const r = await say("9876543210");
  assert.doesNotMatch(r, /Cancel this order/);
});

test("payment links are not faked in production without Razorpay credentials", async () => {
  const payment = require("../src/services/payment.service");
  const prior = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    const result = await payment.createPaymentLink({
      order_id: "O-SECURE-1",
      total: 100,
      name: "Test",
      mobile: "9876543210",
    });
    assert.equal(result.ok, false);
    assert.equal(result.reason, "razorpay_not_configured");
  } finally {
    if (prior === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prior;
  }
});

test("customer list is derived from placed orders", async () => {
  const customers = await storage.listCustomers();
  assert.ok(customers.some((c) => c.phone === P));
});
