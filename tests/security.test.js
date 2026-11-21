require("./helpers"); // sets test env vars
process.env.ADMIN_API_KEY = "test-admin-key";
const test = require("node:test");
const assert = require("node:assert");
const storage = require("../src/services/storage.service");
const chatbot = require("../src/services/chatbot.service");
const { createApp } = require("../src/server");
const html = require("../src/views/dashboard");
storage.init(":memory:");

let server, base;
test.before(async () => {
  await new Promise((r) => { server = createApp().listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

test("every admin data route refuses requests without the key", async () => {
  const gets = ["/orders", "/customers", "/handoffs", "/inbox", "/notifications", "/events", "/contact/919000000000", "/conversations/919000000000/messages"];
  const posts = ["/messages/send", "/messages/broadcast", "/messages/customer", "/orders/O-1001/action", "/handoffs/919000000000/resolve", "/handoffs/919000000000/reopen", "/conversations/919000000000/read", "/notifications/read"];
  let i = 0; // a different caller address each time, so the login lockout does not interfere
  const ip = () => ({ "x-forwarded-for": `10.1.0.${++i}` });
  for (const p of gets) assert.equal((await fetch(`${base}/admin${p}`, { headers: ip() })).status, 401, "GET " + p);
  for (const p of posts) assert.equal((await fetch(`${base}/admin${p}`, { method: "POST", headers: { "Content-Type": "application/json", ...ip() }, body: "{}" })).status, 401, "POST " + p);
  assert.equal((await fetch(`${base}/admin/orders`, { headers: { "x-admin-api-key": "wrong", ...ip() } })).status, 401);
});

test("the dashboard page is public but holds no data, and is served with a content-security-policy", async () => {
  const r = await fetch(`${base}/admin/dashboard`);
  assert.equal(r.status, 200);
  assert.ok(r.headers.get("content-security-policy"));
  const text = await r.text();
  assert.ok(!/O-\d{4}/.test(text), "no order data in the page");
});

test("the dashboard never turns customer text into HTML", () => {
  for (const bad of ["innerHTML", "outerHTML", "insertAdjacentHTML", "document.write", "eval(", "new Function"])
    assert.ok(!html.includes(bad), "dashboard must not use " + bad);
});

test("while a human is handling a customer the bot stays silent; MENU brings it back", async () => {
  const P = "919300000001";
  await chatbot.handle(P, "human");
  assert.equal(await chatbot.handle(P, "what flavours do you have?"), null);
  assert.equal(await chatbot.handle(P, "are you there?"), null);
  const back = await chatbot.handle(P, "menu");
  assert.match(back, /Welcome to Sweet Crumbs/);
  assert.equal((await storage.getHandoff(P)).status, "resolved");
  assert.ok(await chatbot.handle(P, "hi")); // bot answers again
});

test("a forgotten handoff expires by itself after 12 hours", async () => {
  const P = "919300000002";
  await chatbot.handle(P, "human");
  const realNow = Date.now;
  Date.now = () => realNow() + chatbot.HANDOFF_MAX_MS + 60000;
  try {
    assert.ok(await chatbot.handle(P, "hello?"), "bot answers after the handoff expired");
  } finally {
    Date.now = realNow;
  }
});

test("STOP still works during a handoff", async () => {
  const P = "919300000003";
  await chatbot.handle(P, "human");
  assert.match(await chatbot.handle(P, "stop"), /unsubscribed/i);
  assert.equal((await storage.getContact(P)).optedOut, true);
});