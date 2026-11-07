const whatsapp = require('../services/whatsapp.service');

// Images, audio, documents, etc. are not processed (no extra cost, no risk).
async function handleMedia(msg) {
  await whatsapp.sendReply(msg.from,
    "Thanks! I can only read text messages right now. Please type your request or choose an option.\n[BUTTONS: Main menu | Talk to Shop Owner]");
}
module.exports = { handleMedia };
