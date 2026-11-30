const storage = require("./storage.service");
const { config } = require("../config/env");

const DAY = 86400000;
const rupees = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");

// Start/end of a period in the shop's timezone, returned as UTC ISO strings (orders.created_at is UTC ISO).
function period(kind, now = Date.now(), offsetMin = config.tzOffsetMin) {
  const off = offsetMin * 60000;
  const local = new Date(now + off);
  const dayStart =
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) -
    off;
  let from = dayStart;
  let to = dayStart + DAY;
  if (kind === "yesterday") {
    from = dayStart - DAY;
    to = dayStart;
  } else if (kind === "month") {
    from = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - off;
    to = Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + 1, 1) - off;
  }
  const label = new Date(from + off).toLocaleDateString("en-IN", {
    timeZone: "UTC",
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(kind === "month" ? { day: undefined } : {}),
  });
  return {
    fromIso: new Date(from).toISOString(),
    toIso: new Date(to).toISOString(),
    label,
  };
}

// Earnings = orders that are Paid and not Cancelled. Unpaid ones are shown separately.
function summarize(orders) {
  const r = {
    total: orders.length,
    cancelled: 0,
    paid: 0,
    earnings: 0,
    pendingPay: 0,
    pendingAmount: 0,
  };
  for (const o of orders) {
    if (o.order_status === "Cancelled") {
      r.cancelled++;
      continue;
    }
    if (o.payment_status === "Paid") {
      r.paid++;
      r.earnings += Number(o.total) || 0;
    } else {
      r.pendingPay++;
      r.pendingAmount += Number(o.total) || 0;
    }
  }
  return r;
}

async function report(kind = "today", now = Date.now()) {
  const p = period(kind, now);
  const orders = await storage.listOrdersBetween(p.fromIso, p.toIso);
  const s = summarize(orders);
  const title =
    kind === "month"
      ? "This month"
      : kind === "yesterday"
        ? "Yesterday"
        : "Today";
  return {
    orders,
    text:
      `\u{1F4CA} ${title} (${p.label})\n` +
      `Total orders: ${s.total}\n` +
      `Cancelled: ${s.cancelled}\n` +
      `Paid orders: ${s.paid}\n` +
      `Total earnings: ${rupees(s.earnings)}\n` +
      `Waiting for payment: ${s.pendingPay} (${rupees(s.pendingAmount)})`,
  };
}

module.exports = { period, summarize, report, rupees };
