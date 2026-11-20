require("./helpers"); // sets test env vars
process.env.SESSION_TIMEOUT_MS = "60";
const test = require("node:test");
const assert = require("node:assert");
const storage = require("../src/services/storage.service");
const chatbot = require("../src/services/chatbot.service");
storage.init(":memory:");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const P = "918000000001";

test("an unfinished order is reset after the timeout, with a friendly message", async () => {
  await chatbot.handle(P, "hi");
  await storage.saveSession(P, { state: "o_confirm", draft: { name: "Asha" } });
  await sleep(120);
  const reply = await chatbot.handle(P, "2");
  assert.match(reply, /Welcome back/);
  const s = await storage.getSession(P);
  assert.equal(s.state, "idle");
  assert.deepEqual(s.draft, {});
});

test("inside the timeout the order flow continues untouched", async () => {
  await chatbot.handle(P, "hi");
  await storage.saveSession(P, { state: "o_confirm", draft: { name: "Asha" } });
  const reply = await chatbot.handle(P, "something");
  assert.doesNotMatch(reply, /Welcome back/);
  assert.equal((await storage.getSession(P)).state, "o_confirm");
});

test("after the timeout, menu words still work normally and idle chats are not touched", async () => {
  await storage.saveSession(P, { state: "o_confirm", draft: {} });
  await sleep(120);
  assert.doesNotMatch(await chatbot.handle(P, "menu"), /Welcome back/);
  await sleep(120);
  assert.doesNotMatch(await chatbot.handle(P, "hi"), /Welcome back/); // idle session: nothing to clear
});