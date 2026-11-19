const { sign, textPayload, tapPayload } = require("./helpers"); // sets test env vars
process.env.ADMIN_API_KEY = "test-admin-key";
const test = require("node:test");
const assert = require("node:assert");
const storage = require("../src/services/storage.service");
const { createApp } = require("../src/server");
storage.init(":memory:");

// Fake Graph API: every message gets its own WhatsApp message id, like the real one.
let n = 0;
let failNext = false;
const realFetch = global.fetch;
global.fetch = async (url, opts) => {
  if (!String(url).includes("graph.facebook.com")) return realFetch(url, opts);
  if (failNext) {
    failNext = false;
    return { ok: false, status: 400, json: async () => ({}), text: async () => "bad request" };
  }
  return { ok: true, status: 200, json: async () => ({ messages: [{ id: `wamid.out.${++n}` }] }), text: async () => "" };
};

let server, base;
test.before(async () => {
  await new Promise((r) => { server = createApp().listen(0, r); });
  base = `http://localhost:${server.address().port}`;
});
test.after(() => server.close());

const wait = () => new Promise((r) => setTimeout(r, 150));
async function post(payload) {
  const body = JSON.stringify(payload);
  const r = await fetch(`${base}/webhook`, { method: "POST", headers: { "Content-Type": "application/json", "X-Hub-Signature-256": sign(body) }, body });
  await wait();
  return r;
}
const admin = (path, opts = {}) =>
  fetch(`${base}${path}`, { ...opts, headers: { "x-admin-api-key": "test-admin-key", "Content-Type": "application/json", ...(opts.headers || {}) } });

test("customer message and bot reply are both logged, without button markers", async () => {
  await post(textPayload("911111111111", "hi", "wamid.in.1"));
  const m = await storage.listMessages("911111111111");
  assert.equal(m.length, 2);
  assert.deepEqual([m[0].direction, m[0].sender, m[0].text], ["in", "customer", "hi"]);
  assert.deepEqual([m[1].direction, m[1].sender], ["out", "bot"]);
  assert.match(m[1].text, /^Welcome to Sweet Crumbs/);
  assert.doesNotMatch(m[1].text, /\[BUTTONS/);
});

test("the same webhook delivered twice is logged once", async () => {
  await post(textPayload("912222222222", "hi", "wamid.in.dup"));
  await post(textPayload("912222222222", "hi", "wamid.in.dup"));
  const m = await storage.listMessages("912222222222");
  assert.equal(m.filter((x) => x.direction === "in").length, 1);
});

test("a button tap is logged as its title", async () => {
  await post(tapPayload("913333333333", "Order now", "wamid.in.tap"));
  assert.equal((await storage.listMessages("913333333333"))[0].text, "Order now");
});

test("an image is logged as a placeholder", async () => {
  await post({ object: "whatsapp_business_account", entry: [{ changes: [{ value: { messages: [{ from: "914444444444", id: "wamid.in.img", type: "image", image: { id: "1" } }] } }] }] });
  assert.equal((await storage.listMessages("914444444444"))[0].text, "[image]");
});

test("delivery status only moves forward, and failed always wins", async () => {
  const out = (await storage.listMessages("911111111111")).find((x) => x.direction === "out");
  const status = (s) => post({ object: "whatsapp_business_account", entry: [{ changes: [{ value: { statuses: [{ id: out.wamid, status: s }] } }] }] });
  const now = async () => (await storage.listMessages("911111111111")).find((x) => x.wamid === out.wamid).status;
  await status("read");
  await status("delivered"); // late, out-of-order event
  await status("sent");
  assert.equal(await now(), "read");
  await status("failed");
  assert.equal(await now(), "failed");
});

test("admin conversation endpoint: needs the key, validates the phone, pages back", async () => {
  assert.equal((await fetch(`${base}/admin/conversations/911111111111/messages`)).status, 401);
  assert.equal((await admin("/admin/conversations/abc/messages")).status, 400);
  const all = await (await admin("/admin/conversations/911111111111/messages")).json();
  assert.equal(all.messages.length, 2);
  const one = await (await admin("/admin/conversations/911111111111/messages?limit=1")).json();
  assert.equal(one.messages.length, 1);
  const older = await (await admin(`/admin/conversations/911111111111/messages?limit=5&before=${one.messages[0].id}`)).json();
  assert.equal(older.messages.length, 1);
  assert.equal(older.messages[0].direction, "in");
});

test("an admin reply inside the 24h window is logged as sender admin", async () => {
  const r = await admin("/admin/messages/customer", { method: "POST", body: JSON.stringify({ to: "913333333333", text: "Your cake is ready!" }) });
  assert.equal((await r.json()).mode, "free");
  const last = (await storage.listMessages("913333333333")).pop();
  assert.deepEqual([last.direction, last.sender, last.text], ["out", "admin", "Your cake is ready!"]);
});

test("an admin template message is logged with its text", async () => {
  const r = await admin("/admin/messages/customer", { method: "POST", body: JSON.stringify({ to: "915555555555", text: "Fresh cakes today" }) });
  assert.equal((await r.json()).mode, "template");
  const last = (await storage.listMessages("915555555555")).pop();
  assert.match(last.text, /^\[Template business_first_contact\] .*Fresh cakes today/);
});

test("a failed send is logged as failed and reported to the admin", async () => {
  failNext = true;
  const r = await admin("/admin/messages/customer", { method: "POST", body: JSON.stringify({ to: "913333333333", text: "This will fail" }) });
  assert.equal(r.status, 502);
  const last = (await storage.listMessages("913333333333")).pop();
  assert.deepEqual([last.text, last.status], ["This will fail", "failed"]);
});