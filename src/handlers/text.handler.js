const chatbot = require('../services/chatbot.service');
const whatsapp = require('../services/whatsapp.service');

async function handleText(msg) {
  const reply = await chatbot.handle(msg.from, msg.text.body);
  await whatsapp.sendReply(msg.from, reply);
}
module.exports = { handleText };
