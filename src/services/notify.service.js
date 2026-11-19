const logger = require("../utils/logger");

// Sends a private alert to the shop owner on Telegram (free).
// If Telegram is not configured it only writes a log line, so nothing breaks.
async function notifyOwner(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    logger.info("OWNER ALERT (Telegram not configured)", { text: String(text).slice(0, 200) });
    return false;
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: String(text).slice(0, 3500), disable_web_page_preview: true }),
      signal: AbortSignal.timeout(4000), // never keep the customer waiting on Telegram
    });
    if (!res.ok) logger.warn("OWNER ALERT FAILED", { status: res.status });
    return res.ok;
  } catch (e) {
    logger.warn("OWNER ALERT FAILED", { error: e.message });
    return false;
  }
}

// Link to the dashboard (Vercel sets VERCEL_PROJECT_PRODUCTION_URL automatically).
function dashboardLink() {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return host ? `https://${host}/admin/dashboard` : "";
}

module.exports = { notifyOwner, dashboardLink };