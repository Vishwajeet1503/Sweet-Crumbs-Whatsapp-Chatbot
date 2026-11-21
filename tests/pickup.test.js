require("./helpers"); // sets test env vars
process.env.SHOP_ADDRESS = "12 MG Road, Pune 411001";
process.env.SHOP_MAP_LINK = "https://maps.app.goo.gl/abc";
process.env.SHOP_HOURS = "10 AM - 8 PM";
const test = require("node:test");
const assert = require("node:assert");
const storage = require("../src/services/storage.service");
const chatbot = require("../src/services/chatbot.service");
const { statusMessage } = require("../src/services/orderstatus.service");
const { pickupText } = require("../src/services/shopinfo");
storage.init(":memory:");

async function placeOrder(phone, receive) {
  await storage.saveSession(phone, { state: "o_confirm", draft: { name: "Asha", mobile: "9876543210", flavour: "Vanilla", size: "500g", qty: 1, total: 450, date: "2026-12-20", time: "2:00 PM", receive, address: receive === "Delivery" ? "Flat 4, Baner" : "", message: "" } });
  return chatbot.handle(phone, "Yes, confirm");
}

test("pickup text has address, hours and map", () => {
  assert.equal(pickupText(), "Pickup address: 12 MG Road, Pune 411001\nOpen: 10 AM - 8 PM\nMap: https://maps.app.goo.gl/abc");
});

test("pickup order confirmation includes the shop address", async () => {
  const r = await placeOrder("919500000001", "Pickup");
  assert.match(r, /Order confirmed/);
  assert.match(r, /Pickup address: 12 MG Road/);
});

test("delivery order confirmation does not mention the pickup address", async () => {
  const r = await placeOrder("919500000002", "Delivery");
  assert.doesNotMatch(r, /Pickup address/);
});

test("the ready message includes the address for pickup only", () => {
  assert.match(statusMessage("ready", { order_id: "O-1", receive: "Pickup" }), /ready for pickup[\s\S]*12 MG Road/);
  assert.doesNotMatch(statusMessage("ready", { order_id: "O-1", receive: "Delivery" }), /MG Road/);
});