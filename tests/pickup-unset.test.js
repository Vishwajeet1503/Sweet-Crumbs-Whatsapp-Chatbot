require("./helpers"); // SHOP_ADDRESS is not set here
const test = require("node:test");
const assert = require("node:assert");
const { statusMessage } = require("../src/services/orderstatus.service");
const { pickupText } = require("../src/services/shopinfo");
test("without SHOP_ADDRESS nothing is added and nothing breaks", () => {
  assert.equal(pickupText(), "");
  assert.equal(statusMessage("ready", { order_id: "O-1", receive: "Pickup" }), "Your order O-1 is ready for pickup. See you soon!");
});