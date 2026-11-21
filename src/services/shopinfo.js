const { config } = require("../config/env");

// The text shown to customers who collect their cake. Empty when SHOP_ADDRESS is not set, so nothing breaks.
function pickupText() {
  const { address, mapLink, hours } = config.shop;
  if (!address) return "";
  return `Pickup address: ${address}` + (hours ? `\nOpen: ${hours}` : "") + (mapLink ? `\nMap: ${mapLink}` : "");
}

module.exports = { pickupText };