const { config } = require("../config/env");
const stats = require("./stats.service");

const isOwner = (phone) =>
  !!config.ownerPhone && String(phone) === config.ownerPhone;

const HELP =
  "Owner commands:\n" +
  "today - orders and earnings today\n" +
  "yesterday - same for yesterday\n" +
  "month - this month so far\n" +
  "cancelled - cancelled orders today and this month";

// Returns "today" | "yesterday" | "month" | "cancelled" | "help" | null. Only exact report phrases match,
// so the owner can still test the normal order flow with the same number.
function parse(text) {
  const t = String(text || "")
    .toLowerCase()
    .replace(/[^a-z ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (["owner", "owner help", "reports", "report help"].includes(t))
    return "help";
  if (/\bcancel+ed\b|\bcancellations?\b/.test(t) && !/^cancel$/.test(t))
    return "cancelled";
  const topic =
    /\b(orders?|earnings?|sales?|total|report|summary|revenue)\b/.test(t);
  const when = t.match(/\b(today|yesterday|month)\b/);
  if (when && (topic || /^(today|yesterday|month|this month)$/.test(t)))
    return when[1];
  if (/^(report|summary|sales|earnings)$/.test(t)) return "today";
  return null;
}

// Returns the reply text for the owner, or null when this is not an owner report request.
async function tryOwner(phone, text) {
  if (!isOwner(phone)) return null;
  const kind = parse(text);
  if (!kind) return null;
  if (kind === "help") return HELP;
  if (kind !== "cancelled") return (await stats.report(kind)).text;
  const day = await stats.report("today");
  const month = await stats.report("month");
  const c = (r) => r.orders.filter((o) => o.order_status === "Cancelled");
  const ids =
    c(day)
      .map((o) => o.order_id)
      .join(", ") || "none";
  return `❌ Cancelled orders\nToday: ${c(day).length} (${ids})\nThis month: ${c(month).length}`;
}

module.exports = { isOwner, parse, tryOwner };
