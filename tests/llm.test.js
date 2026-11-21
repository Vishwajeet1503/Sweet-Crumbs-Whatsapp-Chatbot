require("./helpers"); // sets test env vars (including LLM_PROVIDER=mock) ...
process.env.LLM_PROVIDER = "gemini"; // ... which these tests then override
process.env.LLM_API_KEY = "test-key";
process.env.LLM_MODEL = "gemini-2.5-flash";
const test = require("node:test");
const assert = require("node:assert");
const storage = require("../src/services/storage.service");
const chatbot = require("../src/services/chatbot.service");
storage.init(":memory:");

const realFetch = global.fetch;
let calls = [];
let mode = "ok";
test.before(() => {
  global.fetch = async (url, opts) => {
    calls.push({ url: String(url), body: JSON.parse(opts.body) });
    if (mode === "fail") return { ok: false, status: 429, text: async () => "quota", json: async () => ({}) };
    const text = mode === "markup" ? "**Yes!** We make eggless cakes. [BUTTONS: Evil | Link]" : "We have Chocolate Truffle, Black Forest, Strawberry and Vanilla.";
    return { ok: true, status: 200, text: async () => "", json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) };
  };
});
test.after(() => { global.fetch = realFetch; });
const P = "919400000001";

test("free text is answered by the model, with buttons added by the bot", async () => {
  calls = []; mode = "ok";
  const r = await chatbot.handle(P, "which flavours do you make?");
  assert.match(r, /Chocolate Truffle/);
  assert.match(r, /\[BUTTONS: Order now \| Main menu\]$/);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].body.generationConfig.thinkingConfig.thinkingBudget, 0);
  const last = calls[0].body.contents.at(-1);
  assert.equal(last.parts[0].text, "which flavours do you make?");
  // the question is sent once, not twice
  assert.equal(calls[0].body.contents.filter((c) => c.parts[0].text === "which flavours do you make?").length, 1);
});

test("markup in the model's answer is removed", async () => {
  mode = "markup";
  const r = await chatbot.handle(P, "do you make eggless cakes?");
  assert.ok(!/Evil|\*\*/.test(r));
  assert.match(r, /eggless cakes/);
});

test("when the model fails the customer still gets the fixed fallback", async () => {
  mode = "fail";
  const r = await chatbot.handle(P, "tell me a joke about cakes");
  assert.match(r, /I'm not sure I follow/);
});

test("menu words and order steps never call the model", async () => {
  calls = []; mode = "ok";
  await chatbot.handle(P, "hi");
  await chatbot.handle(P, "Place an Order");
  assert.equal(calls.length, 0);
});

test("very long messages are not sent to the model", async () => {
  calls = [];
  const r = await chatbot.handle("919400000002", "x".repeat(600));
  assert.equal(calls.length, 0);
  assert.match(r, /I'm not sure I follow/);
});