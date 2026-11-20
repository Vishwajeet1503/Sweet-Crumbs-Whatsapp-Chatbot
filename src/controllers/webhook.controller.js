const { config } = require("../config/env");
const { verifySignature } = require("../utils/validation");
const storage = require("../services/storage.service");
const whatsapp = require("../services/whatsapp.service");
const { handleText } = require("../handlers/text.handler");
const { handleInteractive } = require("../handlers/interactive.handler");
const { handleMedia } = require("../handlers/media.handler");
const logger = require("../utils/logger");

function verify(req, res) {
  const {
    "hub.mode": mode,
    "hub.verify_token": token,
    "hub.challenge": challenge,
  } = req.query;

  if (mode === "subscribe" && token && token === config.verifyToken) {
    return res.status(200).send(String(challenge));
  }

  return res.sendStatus(403);
}

// What the customer sent, as readable text for the conversation log.
function inboundText(msg) {
  if (msg.type === "text") return msg.text?.body || "";
  if (msg.type === "interactive") {
    const i = msg.interactive || {};
    return (i.button_reply || i.list_reply || {}).title || "";
  }
  if (msg.type === "button")
    return msg.button?.text || msg.button?.payload || "";
  return `[${msg.type || "message"}]${msg[msg.type]?.caption ? " " + msg[msg.type].caption : ""}`;
}

async function logInbound(msg) {
  try {
    await storage.addMessage({
      phone: msg.from,
      direction: "in",
      sender: "customer",
      text: inboundText(msg),
      wamid: msg.id,
      createdAt: msg.timestamp ? Number(msg.timestamp) * 1000 : Date.now(),
    });
  } catch (error) {
    logger.warn("MESSAGE LOG FAILED", { id: msg.id, error: error.message });
  }
}

// Marks a message as fully handled so a Meta retry is ignored. Never throws.
async function finish(id) {
  try {
    await storage.markDone(id);
  } catch (error) {
    logger.warn("MARK DONE FAILED", { id, error: error.message });
  }
}

// Process each incoming WhatsApp message.
async function processMessage(msg) {
  logger.info("INCOMING WHATSAPP MESSAGE", {
    id: msg.id,
    from: msg.from,
    type: msg.type,
  });

  try {
    // Prevent duplicate processing when Meta retries webhooks.
    if (!(await storage.markSeen(msg.id))) {
      logger.info("DUPLICATE MESSAGE IGNORED", {
        id: msg.id,
      });
      return;
    }
    // Ignore messages WhatsApp re-delivers late (older than 5 minutes).
    const ageSeconds = Date.now() / 1000 - Number(msg.timestamp || 0);
    if (msg.timestamp && ageSeconds > 300) {
      logger.warn("STALE MESSAGE IGNORED", {
        id: msg.id,
        ageSeconds: Math.round(ageSeconds),
      });
      await finish(msg.id);
      return;
    }

    await logInbound(msg);

    if (msg.type === "text") {
      // Normal incoming text messages.
      await handleText(msg);
    } else if (msg.type === "interactive") {
      // Normal WhatsApp interactive buttons and lists.
      await handleInteractive(msg);
    } else if (msg.type === "button") {
      // Template quick-reply buttons.
      // Convert the selected button into a normal text message.
      const buttonText = String(
        msg.button?.text || msg.button?.payload || "",
      ).trim();

      if (buttonText) {
        logger.info("TEMPLATE BUTTON SELECTED", {
          id: msg.id,
          from: msg.from,
          button: buttonText,
        });

        await handleText({
          ...msg,
          type: "text",
          text: {
            body: buttonText,
          },
        });
      } else {
        logger.warn("TEMPLATE BUTTON MESSAGE HAS NO TEXT OR PAYLOAD", {
          id: msg.id,
          from: msg.from,
        });

        await whatsapp.sendReply(msg.from, whatsapp.FALLBACK);
      }
    } else {
      // Images, audio, documents and other media.
      await handleMedia(msg);
    }

    await finish(msg.id);
    logger.info("CHATBOT REPLY PROCESSED", {
      id: msg.id,
      from: msg.from,
      type: msg.type,
    });
  } catch (error) {
    logger.error("MESSAGE PROCESSING FAILED", {
      id: msg.id,
      from: msg.from,
      type: msg.type,
      error: error.message,
      stack: error.stack,
    });

    try {
      await whatsapp.sendReply(msg.from, whatsapp.FALLBACK);
    } catch (sendError) {
      logger.error("FALLBACK REPLY FAILED", {
        id: msg.id,
        error: sendError.message,
      });
    }
    // The customer has been told to try again, so a Meta retry must not process it a second time.
    await finish(msg.id);
  }
}

// Receive webhook events from Meta.
async function receive(req, res) {
  if (config.requireSignature) {
    const signature = req.get("x-hub-signature-256");

    if (!verifySignature(req.rawBody, signature, config.appSecret)) {
      logger.error("WEBHOOK SIGNATURE VERIFICATION FAILED", {
        signaturePresent: Boolean(signature),
        rawBodyPresent: Boolean(req.rawBody),
        appSecretConfigured: Boolean(config.appSecret),
      });

      return res.sendStatus(401);
    }
  }

  const body = req.body || {};

  const messages = (body.entry || []).flatMap((entry) =>
    (entry.changes || []).flatMap((change) => change.value?.messages || []),
  );

  logger.info("WEBHOOK RECEIVED", {
    object: body.object,
    incomingMessages: messages.length,
  });

  if (body.object !== "whatsapp_business_account") {
    return res.sendStatus(200);
  }

  for (const entry of body.entry || []) {
    for (const change of entry.changes || []) {
      const value = change.value || {};

      // Record message delivery/read status updates.
      for (const status of value.statuses || []) {
        try {
          await storage.recordStatus(status.id, status.status);
          await storage.updateMessageStatus(status.id, status.status);
        } catch (error) {
          logger.error("STATUS RECORDING FAILED", {
            id: status.id,
            status: status.status,
            error: error.message,
          });
        }
      }

      // Process incoming customer messages.
      for (const msg of value.messages || []) {
        await processMessage(msg);
      }
    }
  }
  // Vercel freezes the function once the response is sent, so finish all work first.
  res.sendStatus(200);
  req.app.emit("processed");
}

module.exports = {
  verify,
  receive,
  processMessage,
};
