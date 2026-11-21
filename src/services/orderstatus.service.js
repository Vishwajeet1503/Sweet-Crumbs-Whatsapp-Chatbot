// Tells the customer on WhatsApp when the owner moves their order forward.
// Only free-form messages are used (inside WhatsApp's 24-hour window), so this costs nothing.
const storage = require("./storage.service");
const whatsapp = require("./whatsapp.service");
const { pickupText } = require("./shopinfo");

const WINDOW_MS = 23 * 60 * 60 * 1000;
const rs = (n) => "Rs " + Number(n || 0).toLocaleString("en-IN");

function statusMessage(action, o) {
  const id = o.order_id;
  switch (action) {
    case "paid":
      return `Payment received for order ${id} (${rs(o.total)}). Thank you! We will start preparing it soon.`;
    case "preparing":
      return `Good news! We have started preparing your order ${id}.`;
    case "ready":
      return o.receive === "Delivery"
        ? `Your order ${id} is ready and will be dispatched soon.`
        : `Your order ${id} is ready for pickup. See you soon!` + (pickupText() ? `\n\n${pickupText()}` : "");
    case "dispatched":
      return `Your order ${id} is on its way to you.`;
    case "completed":
      return o.receive === "Delivery"
        ? `Your order ${id} has been delivered. Thank you for choosing us - enjoy your cake!`
        : `Thank you for picking up order ${id}. Enjoy your cake!`;
    case "cancelled":
      return `Your order ${id} has been cancelled. If you have any questions, type HUMAN and the shop owner will help.`;
    default:
      return null;
  }
}

// Returns "sent", "off", "opted_out", "window_closed", "no_message" or "failed". Never throws.
async function notifyCustomer(action, order) {
  try {
    if (String(process.env.CUSTOMER_STATUS_MESSAGES || "on").toLowerCase() === "off") return "off";
    const text = statusMessage(action, order);
    if (!text) return "no_message";
    const c = await storage.getContact(order.phone);
    if (c && c.optedOut) return "opted_out";
    if (!c || !c.lastInboundAt || Date.now() - c.lastInboundAt >= WINDOW_MS) return "window_closed";
    await whatsapp.sendReply(order.phone, text, { sender: "bot" });
    return "sent";
  } catch (e) {
    console.error("STATUS MESSAGE ERROR", e.message);
    return "failed";
  }
}

module.exports = { statusMessage, notifyCustomer };