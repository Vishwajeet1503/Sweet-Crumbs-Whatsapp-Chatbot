const crypto = require('crypto');

// Verify Meta's X-Hub-Signature-256 header against the RAW request body.
function verifySignature(rawBody, header, appSecret) {
  if (!header || !appSecret || !rawBody) return false;
  const expected = 'sha256=' + crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(String(header));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Current date in India (UTC+5:30), as a plain Y/M/D at midnight UTC.
function indiaToday(nowMs = Date.now()) {
  const d = new Date(nowMs + 5.5 * 3600 * 1000);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

// Find dd/mm/yyyy in text. Returns {valid, past, iso, display} or null.
function parseDate(text, nowMs) {
  const m = String(text).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!m) return null;
  const [d, mo, y] = [+m[1], +m[2], +m[3]];
  const t = Date.UTC(y, mo - 1, d);
  const check = new Date(t);
  const valid = check.getUTCFullYear() === y && check.getUTCMonth() === mo - 1 && check.getUTCDate() === d;
  const display = `${String(d).padStart(2, '0')}/${String(mo).padStart(2, '0')}/${y}`;
  return { valid, past: valid && t < indiaToday(nowMs), display };
}

// "5:30 PM", "5 pm", "17:30", "5:30" (no meridiem -> needsMeridiem)
function parseTime(text) {
  const m = String(text).trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!m) return null;
  let h = +m[1];
  const min = m[2] ? +m[2] : 0;
  const mer = m[3] ? m[3].toUpperCase() : null;
  if (min > 59) return null;
  if (mer) {
    if (h < 1 || h > 12) return null;
    return { needsMeridiem: false, display: `${h}:${String(min).padStart(2, '0')} ${mer}` };
  }
  if (h > 12 && h <= 23) {
    const mer24 = 'PM';
    return { needsMeridiem: false, display: `${h - 12}:${String(min).padStart(2, '0')} ${mer24}` };
  }
  if (h < 1 || h > 12) return null;
  return { needsMeridiem: true, hour: h, min };
}

function validQuantity(text) {
  const s = String(text).trim();
  if (!/^\d{1,4}$/.test(s)) return { ok: false, reason: 'nan' };
  const n = +s;
  if (n < 1 || n > 10) return { ok: false, reason: 'range', n };
  return { ok: true, n };
}

function validMobile(text) {
  const digits = String(text).replace(/[\s\-+]/g, '').replace(/^91(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

// Split "...body\n[BUTTONS: a | b]" into {body, kind, options, label}
function parseMarker(text) {
  const t = String(text || '');
  const m = t.match(/\[(BUTTONS|LIST):([^\]]*)\]\s*$/i);
  if (!m) return { body: t.trim(), kind: null, options: [] };
  const parts = m[2].split('|').map((s) => s.trim()).filter(Boolean);
  const body = t.slice(0, m.index).trim();
  if (m[1].toUpperCase() === 'BUTTONS') return { body, kind: 'buttons', options: parts.slice(0, 3) };
  return { body, kind: 'list', label: parts[0] || 'Choose', options: parts.slice(1, 11) };
}

module.exports = { verifySignature, parseDate, parseTime, validQuantity, validMobile, parseMarker, indiaToday };
