const { mockFetch } = require("./helpers");
process.env.OWNER_PHONE = "9876543210";
process.env.CRON_SECRET = "cron-secret-123";
const test = require("node:test");
const assert = require("node:assert");
const storage = require("../src/services/storage.service");
const { createApp } = require("../src/server");
storage.init(":memory:");

const call = async (key, q = "") => {
  const sent = mockFetch();
  const srv = createApp().listen(0);
  const r = await fetch(
    `http://127.0.0.1:${srv.address().port}/cron/daily${q}`,
    { headers: key ? { "x-cron-key": key } : {} },
  );
  const j = await r.json();
  srv.close();
  return { status: r.status, j, sent };
};

test("wrong or missing key is rejected", async () => {
  assert.equal((await call("")).status, 401);
  assert.equal((await call("nope")).status, 401);
});

test("sends one report to the owner, once per day", async () => {
  const a = await call("cron-secret-123");
  assert.equal(a.j.whatsapp, true);
  assert.equal(a.sent[0].body.to, "919876543210");
  assert.match(a.sent[0].body.text.body, /End-of-day report/);
  assert.equal((await call("cron-secret-123")).j.skipped, "already_sent");
  assert.equal((await call("cron-secret-123", "?force=1")).j.whatsapp, true);
});
