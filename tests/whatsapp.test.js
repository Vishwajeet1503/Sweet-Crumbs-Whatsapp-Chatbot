const h = require('./helpers');
const test = require('node:test');
const assert = require('node:assert');
const wa = require('../src/services/whatsapp.service');
const v = require('../src/utils/validation');

test('buttons payload: max 3, titles <= 20 chars', () => {
  const p = wa.buildPayload('91999', 'Pick\n[BUTTONS: Yes, confirm | Cancel | A very very long button title here | Extra]');
  assert.equal(p.interactive.type, 'button');
  assert.equal(p.interactive.action.buttons.length, 3);
  assert.ok(p.interactive.action.buttons.every((b) => b.reply.title.length <= 20));
});
test('list payload: rows <= 24 chars, label <= 20', () => {
  const p = wa.buildPayload('91999', 'Hi\n[LIST: Choose option | Browse Cakes | Check Prices | Delivery Information Extra Long Name]');
  assert.equal(p.interactive.type, 'list');
  assert.equal(p.interactive.action.button, 'Choose option');
  assert.ok(p.interactive.action.sections[0].rows.every((r) => r.title.length <= 24));
});
test('plain text and empty body fallback', () => {
  assert.equal(wa.buildPayload('1', 'Hello').type, 'text');
  assert.equal(wa.buildPayload('1', '[BUTTONS: A | B]').text.body, wa.FALLBACK);
});
test('long body falls back to text', () => {
  assert.equal(wa.buildPayload('1', 'x'.repeat(1100) + '\n[BUTTONS: A | B]').type, 'text');
});
test('retries on 500 then succeeds; no retry on 400', async () => {
  let n = 0;
  const f500 = async () => (++n < 3 ? { ok: false, status: 500, text: async () => 'err' } : { ok: true, json: async () => ({}) });
  await wa.postMessage({ a: 1 }, { retries: 2, fetchImpl: f500 });
  assert.equal(n, 3);
  let m = 0;
  const f400 = async () => { m++; return { ok: false, status: 400, text: async () => 'bad' }; };
  await assert.rejects(wa.postMessage({ a: 1 }, { retries: 2, fetchImpl: f400 }));
  assert.equal(m, 1);
});
test('uses configured Graph version in URL', async () => {
  let url;
  await wa.postMessage({}, { fetchImpl: async (u) => { url = u; return { ok: true, json: async () => ({}) }; } });
  assert.match(url, /graph\.facebook\.com\/v25\.0\/123456\/messages/);
});
test('signature check', () => {
  const body = Buffer.from('{"a":1}');
  assert.ok(v.verifySignature(body, h.sign(body), 'secret123'));
  assert.ok(!v.verifySignature(body, 'sha256=bad', 'secret123'));
  assert.ok(!v.verifySignature(body, undefined, 'secret123'));
});
test('validators', () => {
  assert.equal(v.validQuantity('11').reason, 'range');
  assert.ok(v.validQuantity('10').ok);
  assert.equal(v.validMobile('98765 43210'), '9876543210');
  assert.equal(v.validMobile('12345'), null);
  assert.ok(v.parseDate('01/01/2020').past);
  assert.ok(!v.parseDate('01/01/2099').past);
  assert.equal(v.parseDate('31/02/2030').valid, false);
  assert.equal(v.parseTime('5:30 PM').display, '5:30 PM');
  assert.ok(v.parseTime('5:30').needsMeridiem);
});

test('approved template payload supports body parameters', () => {
  const p = wa.buildTemplatePayload('919876543210', 'order_update', 'en_US', ['Asha', 'O-1001']);
  assert.equal(p.type, 'template');
  assert.equal(p.template.name, 'order_update');
  assert.deepEqual(p.template.components[0].parameters.map(x => x.text), ['Asha', 'O-1001']);
});
test('template names are validated', () => {
  assert.throws(() => wa.buildTemplatePayload('9199', 'Bad Template'));
});
