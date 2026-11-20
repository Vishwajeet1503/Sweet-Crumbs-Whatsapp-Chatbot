const { test } = require("node:test");
const assert = require("node:assert");
process.env.DB_DRIVER = "sqlite";
process.env.SQLITE_PATH = ":memory:";
const storage = require("../src/services/storage.service");

test("notifications: unique per order, unread count, mark read", async () => {
  await storage.init();
  const a = await storage.addNotification({ type: "new_order", refId: "O-1", title: "t", body: "b" });
  const b = await storage.addNotification({ type: "new_order", refId: "O-1", title: "t", body: "b" });
  assert.equal(a.inserted, true);
  assert.equal(b.inserted, false);
  assert.equal(await storage.countUnreadNotifications(), 1);
  const list = await storage.listNotifications();
  assert.equal(list.length, 1);
  await storage.markNotificationsRead([list[0].id]);
  assert.equal(await storage.countUnreadNotifications(), 0);
});

test("conversation meta: unread then read", async () => {
  await storage.addMessage({ phone: "911", direction: "in", sender: "customer", text: "help", wamid: "w1" });
  let m = await storage.conversationMeta("911", 0);
  assert.equal(m.unread, 1);
  await storage.markConversationRead("911");
  m = await storage.conversationMeta("911", 0);
  assert.equal(m.unread, 0);
  assert.equal(m.last.text, "help");
});