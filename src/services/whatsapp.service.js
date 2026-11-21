const { firstContactText } = require("./shopinfo");
const { config } = require("../config/env");
const { parseMarker } = require("../utils/validation");
const logger = require("../utils/logger");

const FALLBACK =
  "Sorry, I'm having a temporary problem. Please send your message again in a minute, or type HUMAN to reach the shop owner.";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Turn bot reply text (with optional marker) into a Graph API message payload.
function buildPayload(to, replyText) {
  const { body, kind, options, label } = parseMarker(replyText);

  const base = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
  };

  if (!body) {
    return { ...base, type: "text", text: { body: FALLBACK } };
  }

  const text = body;

  if (kind === "buttons" && options.length && text.length <= 1000) {
    return {
      ...base,
      type: "interactive",
      interactive: {
        type: "button",
        body: { text },
        action: {
          buttons: options.slice(0, 3).map((t, i) => ({
            type: "reply",
            reply: {
              id: `b${i + 1}`,
              title: t.slice(0, 20),
            },
          })),
        },
      },
    };
  }

  if (kind === "list" && options.length && text.length <= 1000) {
    return {
      ...base,
      type: "interactive",
      interactive: {
        type: "list",
        body: { text },
        action: {
          button: label.slice(0, 20),
          sections: [
            {
              title: "Options",
              rows: options.slice(0, 10).map((t, i) => ({
                id: `r${i + 1}`,
                title: t.slice(0, 24),
              })),
            },
          ],
        },
      },
    };
  }

  return {
    ...base,
    type: "text",
    text: { body: text, preview_url: true },
  };
}

// Send a message through WhatsApp Cloud API with retries.
async function postMessage(payload, { retries = 2, fetchImpl = fetch } = {}) {
  const url = `https://graph.facebook.com/${config.graphVersion}/${config.phoneNumberId}/messages`;

  let lastErr;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetchImpl(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.metaToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        return await res.json();
      }

      const errBody = await res.text();

      lastErr = new Error(`Graph API ${res.status}: ${errBody.slice(0, 300)}`);

      // 4xx errors (except 429) should not be retried.
      if (res.status < 500 && res.status !== 429) {
        break;
      }
    } catch (e) {
      lastErr = e;
    }

    if (attempt < retries) {
      await sleep(500 * 2 ** attempt);
    }
  }

  logger.error("send failed", {
    error: lastErr && lastErr.message,
  });

  throw lastErr;
}

// Send a normal chatbot reply.
// Saves what we sent (or tried to send) in the conversation log. Never breaks sending.
async function logOutbound(to, text, sender, res, failed) {
  try {
    const storage = require("./storage.service"); // required here to avoid a circular import
    await storage.addMessage({
      phone: to,
      direction: "out",
      sender,
      text,
      wamid: res && res.messages && res.messages[0] && res.messages[0].id,
      status: failed ? "failed" : "sent",
    });
  } catch (_) {
    /* logging must never stop a customer message */
  }
}

// opts.sender is "bot" (default) or "admin"; the rest of opts goes to postMessage.
async function sendReply(to, text, opts = {}) {
  const { sender = "bot", ...sendOpts } = opts;
  const shown = parseMarker(text).body;
  try {
    const res = await postMessage(buildPayload(to, text), sendOpts);
    await logOutbound(to, shown, sender, res, false);
    return res;
  } catch (e) {
    await logOutbound(to, shown, sender, null, true);
    throw e;
  }
}

// Build an approved WhatsApp template payload.
//
// Supports:
// 1. Existing positional templates: {{1}}, {{2}}, etc.
// 2. Named template: business_first_contact
//    {{business_name}}, {{custom_message}}
function buildTemplatePayload(to, name, language = "en_US", bodyParams = []) {
  if (!/^[a-z0-9_]{1,512}$/.test(String(name || ""))) {
    throw new Error("Invalid template name");
  }

  if (!/^[a-z]{2}_[A-Z]{2}$/.test(String(language || ""))) {
    throw new Error("Invalid template language");
  }

  if (!Array.isArray(bodyParams)) {
    throw new Error("bodyParams must be an array");
  }

  let parameters = [];

  // Named-parameter support for business_first_contact.
  if (name === "business_first_contact") {
    if (bodyParams.length !== 2) {
      throw new Error(
        "business_first_contact requires exactly 2 parameters: business_name and custom_message",
      );
    }

    const parameterNames = ["business_name", "custom_message"];

    parameters = bodyParams.map((value, index) => {
      if (
        value === undefined ||
        value === null ||
        String(value).trim() === ""
      ) {
        throw new Error(`${parameterNames[index]} cannot be empty`);
      }

      return {
        type: "text",
        parameter_name: parameterNames[index],
        text: String(value).slice(0, 1024),
      };
    });
  } else {
    // Preserve support for existing positional templates.
    parameters = bodyParams.map((value) => {
      if (value === undefined || value === null) {
        throw new Error("Template parameter cannot be empty");
      }

      return {
        type: "text",
        text: String(value).slice(0, 1024),
      };
    });
  }

  const payload = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "template",
    template: {
      name,
      language: {
        code: language,
      },
    },
  };

  if (parameters.length) {
    payload.template.components = [
      {
        type: "body",
        parameters,
      },
    ];
  }

  return payload;
}

// Send an approved WhatsApp template.
async function sendTemplate(to, name, language, bodyParams, opts = {}) {
  const { sender = "admin", ...sendOpts } = opts;
  const shown =
    name === "business_first_contact" && (bodyParams || []).length === 2
      ? firstContactText(bodyParams[0], bodyParams[1])
      : `[Template ${name}] ${(bodyParams || []).join(" | ")}`;
  const payload = buildTemplatePayload(to, name, language, bodyParams);
  try {
    const res = await postMessage(payload, sendOpts);
    await logOutbound(to, shown, sender, res, false);
    return res;
  } catch (e) {
    await logOutbound(to, shown, sender, null, true);
    throw e;
  }
}

// Mark incoming WhatsApp message as read.
async function markRead(messageId, opts = {}) {
  try {
    await postMessage(
      {
        messaging_product: "whatsapp",
        status: "read",
        message_id: messageId,
      },
      {
        retries: 0,
        ...opts,
      },
    );
  } catch (_) {
    // Marking a message as read is non-critical.
  }
}

module.exports = {
  buildPayload,
  buildTemplatePayload,
  postMessage,
  sendReply,
  sendTemplate,
  markRead,
  FALLBACK,
};