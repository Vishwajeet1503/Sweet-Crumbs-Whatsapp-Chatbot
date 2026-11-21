const { config } = require("../config/env");

// The text shown to customers who collect their cake. Empty when SHOP_ADDRESS is not set, so nothing breaks.
function pickupText() {
  const { address, mapLink, hours } = config.shop;
  if (!address) return "";
  return `Pickup address: ${address}` + (hours ? `\nOpen: ${hours}` : "") + (mapLink ? `\nMap: ${mapLink}` : "");
}

// The approved "business_first_contact" template body, so chats show what the customer really received.
function firstContactText(businessName, message) {
  return (
    `Hello! \u{1F44B}\n\nThis is ${businessName}.\n\n${message}\n\n` +
    "Tap one of the options below to get started. Our team will be happy to assist you!\n\n" +
    "Thank you for your time! \u2764\uFE0F\n\nIf you don't wish to receive further updates, reply STOP."
  );
}

module.exports = { pickupText, firstContactText };