require("./helpers"); // sets test env vars (LLM stays on the default "mock")
const test = require("node:test");
const assert = require("node:assert");
const storage = require("../src/services/storage.service");
const chatbot = require("../src/services/chatbot.service");
storage.init(":memory:");
test("with no LLM configured, free text gets the fixed fallback and nothing is sent", async () => {
  const real = global.fetch;
  let called = false;
  global.fetch = async () => { called = true; throw new Error("no network expected"); };
  try {
    assert.match(await chatbot.handle("919400000003", "blah blah"), /I'm not sure I follow/);
    assert.equal(called, false);
  } finally { global.fetch = real; }
});