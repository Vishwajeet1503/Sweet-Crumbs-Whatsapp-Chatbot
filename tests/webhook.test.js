const { sign, mockFetch, textPayload, tapPayload } = require("./helpers");
const test = require("node:test");
const assert = require("node:assert");
const storage = require("../src/services/storage.service");
const { createApp } = require("../src/server");
storage.init(":memory:");

let server, base, sent;
test.before(async () => {
  sent = mockFetch();
  await new Promise((r) => {
    server = createApp().listen(0, r);
  });
  base = `http://localhost:${server.address().port}`;
});
test.after(() => server.close());

async function post(payload, { signed = true, badSig = false } = {}) {
  const body = JSON.stringify(payload);
  const headers = { "Content-Type": "application/json" };
  if (signed)
    headers["X-Hub-Signature-256"] = badSig ? "sha256=deadbeef" : sign(body);
  return fetch(`${base}/webhook`, { method: "POST", headers, body });
}
const wait = () => new Promise((r) => setTimeout(r, 200));

test("GET verification: correct token echoes challenge", async () => {
  const r = await fetch(
    `${base}/webhook?hub.mode=subscribe&hub.verify_token=verify123&hub.challenge=555`,
  );
  assert.equal(r.status, 200);
  assert.equal(await r.text(), "555");
});
test("GET verification: wrong token -> 403", async () => {
  const r = await fetch(
    `${base}/webhook?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=555`,
  );
  assert.equal(r.status, 403);
});
test("POST without / with bad signature -> 401, nothing sent", async () => {
  const before = sent.length;
  assert.equal(
    (await post(textPayload("9199", "hi", "w1"), { signed: false })).status,
    401,
  );
  assert.equal(
    (await post(textPayload("9199", "hi", "w1"), { badSig: true })).status,
    401,
  );
  await wait();
  assert.equal(sent.length, before);
});

test('text "hi" -> welcome buttons sent via Graph API', async () => {
  const before = sent.length;

  assert.equal((await post(textPayload("919111", "hi", "w2"))).status, 200);

  await wait();

  const m = sent[before].body;

  assert.equal(m.to, "919111");
  assert.equal(m.type, "interactive");
  assert.equal(m.interactive.type, "button");

  assert.deepEqual(
    m.interactive.action.buttons.map((button) => button.reply.title),
    ["Order now", "Other Services"],
  );
});

test("duplicate message id is processed once", async () => {
  const before = sent.length;
  await post(textPayload("919222", "hi", "dup1"));
  await post(textPayload("919222", "hi", "dup1"));
  await wait();
  assert.equal(sent.length - before, 1);
});
test("list tap works like typed text", async () => {
  const before = sent.length;
  await post(tapPayload("919333", "Check Prices", "tap1", "list_reply"));
  await wait();
  assert.match(sent[before].body.interactive.body.text, /Prices/);
});
test("status events are accepted and recorded, no reply", async () => {
  const before = sent.length;
  const p = {
    object: "whatsapp_business_account",
    entry: [
      {
        changes: [
          { value: { statuses: [{ id: "wamid.x", status: "delivered" }] } },
        ],
      },
    ],
  };
  assert.equal((await post(p)).status, 200);
  await wait();
  assert.equal(sent.length, before);
});
test("image message gets a polite text-only reply", async () => {
  const before = sent.length;
  const p = {
    object: "whatsapp_business_account",
    entry: [
      {
        changes: [
          {
            value: {
              messages: [{ from: "919444", id: "img1", type: "image" }],
            },
          },
        ],
      },
    ],
  };
  await post(p);
  await wait();
  assert.match(JSON.stringify(sent[before].body), /only read text/);
});
test("Graph API failure -> server still answers 200 (no crash)", async () => {
  const keep = global.fetch;
  global.fetch = async (u, o) =>
    String(u).includes("graph.facebook.com")
      ? { ok: false, status: 400, text: async () => "bad" }
      : keep(u, o);
  const r = await post(textPayload("919555", "hi", "fail1"));
  assert.equal(r.status, 200);
  await wait();
  global.fetch = keep;
});
test("/health reports database readiness", async () => {
  const r = await fetch(`${base}/health`);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, checks: { database: "ok" } });
});
