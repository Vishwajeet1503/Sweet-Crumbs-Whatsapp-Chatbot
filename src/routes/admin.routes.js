
const router = require('express').Router();
const crypto = require('crypto');
const { config } = require('../config/env');
const storage = require('../services/storage.service');
const whatsapp = require('../services/whatsapp.service');

function safeEqual(a, b) {
  const aa = Buffer.from(String(a || ''));
  const bb = Buffer.from(String(b || ''));
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}
function authenticate(req, res, next) {
  const supplied = req.get('x-admin-api-key');
  if (!config.adminApiKey || !safeEqual(supplied, config.adminApiKey)) return res.sendStatus(401);
  next();
}
router.use(authenticate);

function phone(value) {
  const p = String(value || '').replace(/[+\s()-]/g, '');
  return /^\d{8,15}$/.test(p) ? p : null;
}
function validateTemplate(req, res) {
  const { templateName, language = 'en_US', bodyParams = [] } = req.body || {};
  if (!/^[a-z0-9_]{1,512}$/.test(String(templateName || ''))) {
    res.status(400).json({ error: 'templateName must be a valid approved Meta template name.' }); return null;
  }
  if (!/^[a-z]{2}_[A-Z]{2}$/.test(String(language))) {
    res.status(400).json({ error: 'language must look like en_US.' }); return null;
  }
  if (!Array.isArray(bodyParams) || bodyParams.length > 10 ||
      bodyParams.some((x) => typeof x !== 'string' && typeof x !== 'number')) {
    res.status(400).json({ error: 'bodyParams must be an array of up to 10 text/number values.' }); return null;
  }
  return { templateName, language, bodyParams };
}
router.get('/customers', async (_req, res, next) => {
  try {
    res.json({
      customers: await storage.listCustomers(),
      note: 'Customers are derived from existing orders; this list does not prove marketing opt-in.'
    });
  } catch (error) {
    next(error);
  }
});
router.post('/messages/send', async (req, res) => {
  const t = validateTemplate(req, res); if (!t) return;
  const to = phone(req.body.to);
  if (!to) return res.status(400).json({ error: 'to must be a phone number with country code (8-15 digits).' });
  try {
    const result = await whatsapp.sendTemplate(to, t.templateName, t.language, t.bodyParams);
    res.json({ ok: true, to, messageId: result.messages && result.messages[0] && result.messages[0].id });
  } catch (e) {
    res.status(502).json({ ok: false, to, error: e.message });
  }
});
router.post('/messages/broadcast', async (req, res) => {
  const t = validateTemplate(req, res); if (!t) return;
  if (req.body.purpose === 'marketing' && req.body.marketingOptInConfirmed !== true) {
    return res.status(400).json({ error: 'Marketing broadcasts require confirmed customer opt-in. Set marketingOptInConfirmed=true only after verifying consent for every recipient.' });
  }
  if (!['utility', 'marketing'].includes(req.body.purpose)) {
    return res.status(400).json({ error: 'purpose must be utility or marketing.' });
  }
  if (!Array.isArray(req.body.phones) || !req.body.phones.length || req.body.phones.length > 100) {
    return res.status(400).json({ error: 'phones must contain 1-100 recipients per request.' });
  }
  const recipients = [...new Set(req.body.phones.map(phone).filter(Boolean))];
  if (!recipients.length) return res.status(400).json({ error: 'No valid recipient phone numbers.' });
  const results = [];
  // Sequential sends with a small pause reduce burst traffic and simplify result reporting.
  for (const to of recipients) {
    try {
      const result = await whatsapp.sendTemplate(to, t.templateName, t.language, t.bodyParams);
      results.push({ to, ok: true, messageId: result.messages && result.messages[0] && result.messages[0].id });
    } catch (e) {
      results.push({ to, ok: false, error: e.message });
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  const sent = results.filter((x) => x.ok).length;
  res.status(200).json({ total: results.length, sent, failed: results.length - sent, results });
});
module.exports = router;
