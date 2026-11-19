const chatbot = require('../services/chatbot.service');
const whatsapp = require('../services/whatsapp.service');

// Button/list taps arrive as the option TITLE; we treat it exactly like typed text.
async function handleInteractive(msg) {
  const i = msg.interactive || {};
  const title = (i.button_reply && i.button_reply.title) || (i.list_reply && i.list_reply.title) || '';
  if (!title) return;
  const reply = await chatbot.handle(msg.from, title);
    if (reply) await whatsapp.sendReply(msg.from, reply);
}
module.exports = { handleInteractive };
