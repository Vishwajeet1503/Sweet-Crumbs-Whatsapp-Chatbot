const { sign, textPayload } = require("./helpers"); // sets test env vars
process.env.ADMIN_API_KEY = "test-admin-key";
process.env.SEEN_RECLAIM_MS = "60"; // an unfinished message can be retried after 60 ms (60 s in production)
const test = require("node:test");
const assert = require("node:assert");
const storage = require("../src/services/storage.service");
const { createApp } = require("../src/server");
storage.init(":memory:");

let sent = [];
let n = 0;
const realFetch = global.fetch;
global.fetch = async (url, opts) => {
  if (!String(url).includes("graph.facebook.com")) return realFetch(url, opts);
  sent.push(JSON.parse(opts.body));
  return { ok: true, status: 200, json: async () => ({ messages: [{ id: `wamid.out.${++n}` }] }), text: async () => "" };
};

let server, base;
test.before(async () => {
  await new Promise((r) => { server = createApp().listen(0, r); });
  base = `http://localhost:${server.address().port}`;
});
test.after(() => server.close());
const wait = (ms = 150) => new Promise((r) => setTimeout(r, ms));
async function webhook(payload) {
  const body = JSON.stringify(payload);
  await fetch(`${base}/webhook`, { method: "POST", headers: { "Content-Type": "application/json", "X-Hub-Signature-256": sign(body) }, body });
  await wait();
}
const admin = (path, opts = {}, key = "test-admin-key") =>
  fetch(`${base}${path}`, { ...opts, headers: { "x-admin-api-key": key, "Content-Type": "application/json" } });

test("claim: a finished message is never processed again", async () => {
  assert.equal(await storage.markSeen("m1"), true);
  assert.equal(await storage.markSeen("m1"), false); // still being processed
  await storage.markDone("m1");
  await wait(100);
  assert.equal(await storage.markSeen("m1"), false); // done: a retry is ignored
});

test("claim: a message whose first attempt never finished can be retried", async () => {
  assert.equal(await storage.markSeen("m2"), true); // attempt 1 starts, then the function dies
  assert.equal(await storage.markSeen("m2"), false); // an immediate duplicate is still ignored
  await wait(100);
  assert.equal(await storage.markSeen("m2"), true); // Meta's later retry is processed
  await storage.markDone("m2");
  await wait(100);
  assert.equal(await storage.markSeen("m2"), false);
});

test("webhook: a crashed first attempt is answered when Meta retries", async () => {
  await storage.markSeen("wamid.crash"); // first attempt claimed the message and then died
  await wait(100);
  sent = [];
  await webhook(textPayload("917000000001", "hi", "wamid.crash"));
  assert.equal(sent.length, 1, "the retry should be answered");
  sent = [];
  await webhook(textPayload("917000000001", "hi", "wamid.crash"));
  assert.equal(sent.length, 0, "but only once");
});

test("broadcast: marketing skips customers who replied STOP, utility still reaches them", async () => {
  await webhook(textPayload("917000000002", "STOP", "wamid.stop"));
  await webhook(textPayload("917000000003", "hi", "wamid.ok")); // a normal customer
  const body = (purpose) => JSON.stringify({ phones: ["917000000002", "917000000003"], templateName: "hello_world", language: "en_US", bodyParams: [], purpose, marketingOptInConfirmed: true });
  sent = [];
  let r = await (await admin("/admin/messages/broadcast", { method: "POST", body: body("marketing") })).json();
  assert.deepEqual([r.total, r.sent, r.skipped, r.failed], [2, 1, 1, 0]);
  assert.deepEqual(sent.map((x) => x.to), ["917000000003"]);
  sent = [];
  r = await (await admin("/admin/messages/broadcast", { method: "POST", body: body("utility") })).json();
  assert.deepEqual([r.sent, r.skipped], [2, 0]);
});

test("admin login: 10 wrong keys lock the address, even for the right key", async () => {
  for (let i = 0; i < 10; i++) assert.equal((await admin("/admin/orders", {}, "wrong")).status, 401);
  const locked = await admin("/admin/orders", {}, "test-admin-key");
  assert.equal(locked.status, 429);
  assert.equal(locked.headers.get("retry-after"), "900");
});