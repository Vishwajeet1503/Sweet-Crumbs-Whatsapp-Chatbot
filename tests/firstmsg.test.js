require("./helpers"); // sets test env vars
process.env.ADMIN_API_KEY = "test-admin-key";
const test = require("node:test");
const assert = require("node:assert");
const storage = require("../src/services/storage.service");
const { createApp } = require("../src/server");
storage.init(":memory:");

let server,
  base,
  n = 0,
  sent = [];
const realFetch = global.fetch;
test.before(async () => {
  await new Promise((r) => {
    server = createApp().listen(0, r);
  });
  base = `http://127.0.0.1:${server.address().port}`;
  global.fetch = async (url, opts) => {
    if (String(url).startsWith(base)) return realFetch(url, opts);
    sent.push(JSON.parse(opts.body));
    return {
      ok: true,
      status: 200,
      json: async () => ({ messages: [{ id: `wamid.fm.${++n}` }] }),
      text: async () => "",
    };
  };
});
test.after(() => {
  global.fetch = realFetch;
  server.close();
});
const admin = (path, body) =>
  realFetch(`${base}${path}`, {
    method: "POST",
    headers: {
      "x-admin-api-key": "test-admin-key",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body || {}),
  });

test("first message sends only the two template values and logs the full template text", async () => {
  const r = await admin("/admin/messages/first", {
    to: "9876543210",
    businessName: "Sweet Crumbs Cake Shop",
    message: "We have fresh cakes\ntoday!",
  });
  assert.equal((await r.json()).ok, true);
  const p = sent.at(-1);
  assert.equal(p.to, "919876543210");
  assert.equal(p.template.name, "business_first_contact");
  const params = p.template.components[0].parameters;
  assert.deepEqual(
    params.map((x) => x.text),
    ["Sweet Crumbs Cake Shop", "We have fresh cakes today!"],
  );
  const m = (await storage.listMessages("919876543210")).pop();
  assert.match(
    m.text,
    /^Hello![\s\S]*This is Sweet Crumbs Cake Shop\.[\s\S]*We have fresh cakes today![\s\S]*reply STOP\.$/,
  );
});

test("first message validates its inputs and respects STOP", async () => {
  assert.equal(
    (await admin("/admin/messages/first", { to: "123", message: "hi" })).status,
    400,
  );
  assert.equal(
    (await admin("/admin/messages/first", { to: "9876543211", message: "" }))
      .status,
    400,
  );
  assert.equal(
    (
      await admin("/admin/messages/first", {
        to: "9876543211",
        message: "x".repeat(601),
      })
    ).status,
    400,
  );
  await storage.touchContact("919876543299");
  await storage.setOptOut("919876543299", true);
  assert.equal(
    (await admin("/admin/messages/first", { to: "9876543299", message: "hi" }))
      .status,
    403,
  );
});

test("clear keeps the chat's request, delete removes it; orders and STOP records stay", async () => {
  const P = "919888888888";
  await storage.touchContact(P);
  await storage.setOptOut(P, true);
  await storage.openHandoff(P, "help");
  await storage.addMessage({
    phone: P,
    direction: "in",
    sender: "customer",
    text: "hello",
    wamid: "fm-1",
  });
  assert.equal((await admin(`/admin/conversations/${P}/clear`)).status, 200);
  assert.equal((await storage.listMessages(P)).length, 0);
  assert.equal((await storage.getHandoff(P)).status, "open");

  await storage.addMessage({
    phone: P,
    direction: "in",
    sender: "customer",
    text: "again",
    wamid: "fm-2",
  });
  assert.equal((await admin(`/admin/conversations/${P}/delete`)).status, 200);
  assert.equal((await storage.listMessages(P)).length, 0);
  assert.ok(
    !(await storage.getHandoff(P)) ||
      (await storage.getHandoff(P)).status !== "open",
  );
  assert.equal((await storage.getContact(P)).optedOut, true); // STOP must survive a delete
  assert.equal((await admin("/admin/conversations/abc/delete")).status, 400);
});
