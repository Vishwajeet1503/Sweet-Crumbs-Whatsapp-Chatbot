// Tiny logger. Masks anything that looks like a secret.
const SECRET_KEYS = /(token|secret|key|authorization)/i;

function mask(value) {
  if (typeof value === 'string') return value.length > 8 ? value.slice(0, 4) + '***' : '***';
  return '***';
}

function clean(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const out = Array.isArray(obj) ? [] : {};
  for (const [k, v] of Object.entries(obj)) {
    out[k] = SECRET_KEYS.test(k) ? mask(v) : clean(v);
  }
  return out;
}

const silent = process.env.NODE_ENV === 'test';
const log = (level) => (msg, meta) => {
  if (silent) return;
  const line = `${new Date().toISOString()} [${level}] ${msg}` + (meta ? ' ' + JSON.stringify(clean(meta)) : '');
  (level === 'error' ? console.error : console.log)(line);
};

module.exports = { info: log('info'), warn: log('warn'), error: log('error'), clean };
