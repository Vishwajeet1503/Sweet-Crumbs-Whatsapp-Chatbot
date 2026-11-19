// Runs the same storage checks against a real Postgres. Skipped unless TEST_DATABASE_URL is set:
//   TEST_DATABASE_URL=postgresql://user:pass@localhost:5432/testdb PGSSL=disable npm test
const url = process.env.TEST_DATABASE_URL;
const test = require("node:test");
const assert = require("node:assert");
if (!url) {
  test("postgres storage tests skipped (set TEST_DATABASE_URL to run)", { skip: true }, () => {});
} else {
  process.env.DATABASE_URL = url;
  const storage = require("../src/services/postgres.storage");
  const phone = "9199" + Date.now();
  // The connection pool stays open, so run with: node --test --test-force-exit

  test("pg: messages are stored, ordered and not duplicated by WhatsApp id", async () => {
    await storage.addMessage({ phone, direction: "in", sender: "customer", text: "hi", wamid: phone + "a" });
    await storage.addMessage({ phone, direction: "in", sender: "customer", text: "hi again", wamid: phone + "a" });
    await storage.addMessage({ phone, direction: "out", sender: "bot", text: "Welcome", wamid: phone + "b" });
    const m = await storage.listMessages(phone);
    assert.deepEqual(m.map((x) => x.text), ["hi", "Welcome"]);
    assert.equal(typeof m[0].id, "number");
    assert.equal(typeof m[0].createdAt, "number");
  });
  test("pg: status moves forward only, failed wins", async () => {
    const get = async () => (await storage.listMessages(phone)).find((x) => x.wamid === phone + "b").status;
    await storage.updateMessageStatus(phone + "b", "read");
    await storage.updateMessageStatus(phone + "b", "delivered");
    assert.equal(await get(), "read");
    await storage.updateMessageStatus(phone + "b", "failed");
    assert.equal(await get(), "failed");
  });
  test("pg: paging with before", async () => {
    const all = await storage.listMessages(phone);
    const older = await storage.listMessages(phone, { limit: 5, beforeId: all[1].id });
    assert.deepEqual(older.map((x) => x.text), ["hi"]);
  });
}