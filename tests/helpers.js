process.env.NODE_ENV = 'test';
process.env.DB_DRIVER = 'sqlite';
process.env.DB_PATH = ':memory:';
process.env.META_ACCESS_TOKEN = 'test_token';
process.env.PHONE_NUMBER_ID = '123456';
process.env.VERIFY_TOKEN = 'verify123';
process.env.APP_SECRET = 'secret123';
process.env.LLM_PROVIDER = 'mock';
process.env.RAZORPAY_KEY_ID = '';
process.env.RAZORPAY_KEY_SECRET = '';
const crypto = require('crypto');

const sign = (body) => 'sha256=' + crypto.createHmac('sha256', 'secret123').update(body).digest('hex');

// Replace global fetch to capture messages "sent to WhatsApp".
const realFetch = global.fetch;
function mockFetch() {
  const sent = [];
  global.fetch = async (url, opts) => {
    if (!String(url).includes('graph.facebook.com')) return realFetch(url, opts);
    sent.push({ url, body: JSON.parse(opts.body) });
    return { ok: true, status: 200, json: async () => ({ messages: [{ id: 'wamid.out' }] }), text: async () => '' };
  };
  return sent;
}

function textPayload(from, body, id) {
  return { object: 'whatsapp_business_account', entry: [{ changes: [{ value: { messages: [{ from, id, type: 'text', text: { body } }] } }] }] };
}
function tapPayload(from, title, id, kind = 'button_reply') {
  return { object: 'whatsapp_business_account', entry: [{ changes: [{ value: { messages: [{ from, id, type: 'interactive', interactive: { type: kind, [kind]: { id: 'x', title } } }] } }] }] };
}
module.exports = { realFetch, sign, mockFetch, textPayload, tapPayload };
