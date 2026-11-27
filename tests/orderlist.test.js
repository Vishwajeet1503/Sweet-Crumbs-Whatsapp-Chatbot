require("./helpers"); // sets test env vars
const test = require("node:test");
const assert = require("node:assert");
const storage = require("../src/services/storage.service");
const bot = require("../src/services/chatbot.service");
storage.init(":memory:");

const P = "919600000001";
const say = (t, p = P) => bot.handle(p, t);
const mk = (phone, flavour = "Vanilla") =>
  storage.createOrder({
    phone,
    name: "Asha",
    mobile: "9000000000",
    flavour,
    size: "500g",
    qty: 1,
    total: 450,
    required_at: `2026-12-${String(10 + Math.floor(Math.random() * 15))} 10:00 AM ${Math.random()}`,
    receive: "Pickup",
    address: "",
    message: "",
  });

test("no orders: a friendly message, no Order ID question", async () => {
  const r = await say("Track My Order", "919600000099");
  assert.match(r, /no active orders/);
  assert.doesNotMatch(r, /Order ID/);
});

test("several orders: a list of this number's order IDs, then the chosen one opens", async () => {
  const a = await mk(P, "Vanilla"),
    b = await mk(P, "Chocolate");
  await mk("919600000002"); // someone else's order never appears
  const r = await say("Track My Order");
  assert.match(r, /Which order do you want to track\?/);
  assert.match(
    r,
    new RegExp(
      `\\[LIST: Choose Order \\| ${b.order_id} \\| ${a.order_id} \\| Cancel\\]`,
    ),
  ); // newest first
  assert.doesNotMatch(r, /919600000002/);
  assert.doesNotMatch(r, /Vanilla|Chocolate/); // the message is only the question plus the list
  assert.doesNotMatch(await say(b.order_id), /Order ID/);
  assert.equal((await storage.getSession(P)).state, "idle");
});

test("picked up, delivered and completed orders disappear from the list but stay in the database", async () => {
  const p = "919600000003";
  const keep = await mk(p),
    keep2 = await mk(p);
  const done = await mk(p),
    picked = await mk(p),
    delivered = await mk(p);
  await storage.setOrderField(done.order_id, "order_status", "Completed");
  await storage.setOrderField(picked.order_id, "delivery_status", "Picked Up");
  await storage.setOrderField(
    delivered.order_id,
    "delivery_status",
    "Delivered",
  );
  const r = await say("Request an Invoice", p);
  assert.match(r, /Which order do you need the invoice for\?/);
  for (const o of [keep, keep2]) assert.match(r, new RegExp(o.order_id));
  for (const o of [done, picked, delivered])
    assert.doesNotMatch(r, new RegExp(o.order_id));
  assert.ok(await storage.getOrder(done.order_id)); // never deleted
  // an old order can still be reached by typing its ID, but only by its owner
  assert.match(await say(done.order_id, p), /INVOICE/);
});

test("typing another customer's Order ID is refused", async () => {
  const p = "919600000004";
  await mk(p);
  await mk(p);
  const other = await mk("919600000005");
  await say("Track My Order", p);
  const r = await say(other.order_id, p);
  assert.match(r, /couldn't find that order on this number/);
  assert.doesNotMatch(r, /Order status/);
  assert.match(r, /\[LIST:/); // the list is shown again
});

test("the list never has more than 9 orders plus Cancel", async () => {
  const p = "919600000006";
  for (let i = 0; i < 12; i++) await mk(p);
  const r = await say("Track My Order", p);
  const rows = r.match(/\[LIST: ([^\]]*)\]/)[1].split(" | ");
  assert.equal(rows.length, 11); // button label + 9 orders + Cancel
});
