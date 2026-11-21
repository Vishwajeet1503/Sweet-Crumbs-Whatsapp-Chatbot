require("./helpers"); // sets test env vars
process.env.RAZORPAY_KEY_ID = "rzp_test_x";
process.env.RAZORPAY_KEY_SECRET = "secret";
const test = require("node:test");
const assert = require("node:assert");
const { createPaymentLink } = require("../src/services/payment.service");
const order = { order_id: "O-1009", total: 400, name: "Manthan", mobile: "9879879879" };
const reply = (status, body) => async () => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });

test("a good answer gives the short link and sends amount in paise", async () => {
  let sent;
  const r = await createPaymentLink(order, async (u, o) => { sent = JSON.parse(o.body); return reply(200, { short_url: "https://rzp.io/i/abc" })(); });
  assert.deepEqual([r.ok, r.url], [true, "https://rzp.io/i/abc"]);
  assert.equal(sent.amount, 40000);
  assert.ok(sent.customer);
});

test("a 400 about the customer details is retried without them", async () => {
  const bodies = [];
  const r = await createPaymentLink(order, async (u, o) => {
    bodies.push(JSON.parse(o.body));
    return bodies.length === 1 ? reply(400, { error: { description: "Invalid contact" } })() : reply(200, { short_url: "https://rzp.io/i/def" })();
  });
  assert.equal(r.ok, true);
  assert.equal(bodies.length, 2);
  assert.ok(bodies[0].customer && !bodies[1].customer);
});

test("a 401 is reported with Razorpay's message and not retried", async () => {
  let calls = 0;
  const r = await createPaymentLink(order, async () => { calls++; return reply(401, { error: { description: "Authentication failed" } })(); });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "razorpay_401");
  assert.match(r.detail, /Authentication failed/);
  assert.equal(calls, 1);
});

test("a network error is reported, not thrown", async () => {
  const r = await createPaymentLink(order, async () => { throw new Error("socket hang up"); });
  assert.deepEqual([r.ok, r.reason], [false, "razorpay_request_failed"]);
});