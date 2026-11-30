const express = require("express");
const crypto = require("crypto");
const { config } = require("../config/env");
const storage = require("../services/storage.service");
const stats = require("../services/stats.service");
const whatsapp = require("../services/whatsapp.service");
const { notifyOwner } = require("../services/notify.service");
const logger = require("../utils/logger");

const router = express.Router();

const same = (a, b) => {
  const x = Buffer.from(String(a || ""));
  const y = Buffer.from(String(b || ""));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

// Called by a free scheduler (cron-job.org) 30 minutes after closing. Send header: x-cron-key: <CRON_SECRET>
async function daily(req, res) {
  if (!config.cronSecret || !same(req.get("x-cron-key"), config.cronSecret)) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  if (!config.ownerPhone) return res.status(400).json({ error: "OWNER_PHONE is not set" });
  try {
    const { text, label } = await stats.report("today");
    const body = `\u{1F319} End-of-day report\n${text}`;
    // One report per day: a second call the same day does nothing (add ?force=1 to test).
    const first = await storage.addNotification({ type: "daily_report", refId: label, title: `Daily report ${label}`, body });
    if (!first.inserted && req.query.force !== "1") return res.json({ ok: true, skipped: "already_sent", date: label });
    let sent = false;
    try {
      await whatsapp.sendReply(config.ownerPhone, body, { sender: "bot" });
      sent = true;
    } catch (e) {
      // Usually WhatsApp's 24-hour rule (the owner has not messaged the bot today). The dashboard bell still has it.
      logger.warn("DAILY REPORT WHATSAPP FAILED", { error: e.message });
      await notifyOwner(body);
    }
    return res.json({ ok: true, whatsapp: sent, date: label });
  } catch (e) {
    logger.error("daily report failed", { error: e.message });
    return res.status(500).json({ error: "Report failed" });
  }
}

router.get("/daily", daily);
router.post("/daily", daily);
module.exports = router;