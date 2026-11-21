const { config } = require("../config/env");

// Short, fixed system prompt -> few tokens per call. Deterministic code handles orders/prices/payments.
const SYSTEM = `You are the WhatsApp assistant of Sweet Crumbs Cake Shop (India). Reply in 1-3 short, friendly sentences, plain text, no markdown.
Only answer about cakes, flavours, prices, orders, payments, delivery and tracking. Use ONLY the shop facts given. Never invent prices, order status or payment status.
Flavours: Chocolate Truffle, Black Forest, Strawberry, Vanilla. Sizes: 250g, 500g, 1kg. Quantity 1-10 per order.
Delivery and pickup are both available.
Never ask customers to type HUMAN.
Never claim that the shop owner has been notified.
If a customer explicitly requests human assistance, direct them to the Talk to Shop Owner option.
If the message is unrelated, say: I'm not sure I follow. I can help with cakes, orders, payments and tracking.`;

const UNCLEAR =
  "I'm not sure I follow. I can help with cakes, orders, payments and tracking.\n[BUTTONS: Main menu | Talk to Shop Owner]";

async function withRetry(fn, tries = 2) {
  let err;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (e) {
      err = e;
      await new Promise((r) => setTimeout(r, 400 * (i + 1)));
    }
  }
  throw err;
}

const providers = {
  async mock(history, text) {
    return UNCLEAR.split("\n")[0];
  },

  // Any OpenAI-compatible Chat Completions API (OpenAI, Groq, OpenRouter, Gemini's /openai endpoint, etc.)
  async openai(history, text, fetchImpl = fetch) {
    const base = config.llm.baseUrl || "https://api.openai.com/v1";
    const res = await fetchImpl(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.llm.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: config.llm.model,
        max_tokens: 200,
        temperature: 0.3,
        messages: [
          { role: "system", content: SYSTEM },
          ...history.map((h) => ({
            role: h.role === "bot" ? "assistant" : "user",
            content: h.text,
          })),
          { role: "user", content: text },
        ],
      }),
    });
    if (!res.ok)
      throw new Error(`LLM ${res.status} ${(await res.text()).slice(0, 200)}`);
    const j = await res.json();
    return j.choices?.[0]?.message?.content?.trim() || "";
  },

  async gemini(history, text, fetchImpl = fetch) {
    const model = config.llm.model || "gemini-2.5-flash";
    const res = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: {
          "x-goog-api-key": config.llm.apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM }] },
          // Gemini 2.5 "flash" models spend output tokens on hidden thinking; with a small limit the visible
          // answer can come back empty. Thinking is switched off for them (2.5 pro cannot be switched off).
          generationConfig: {
            maxOutputTokens: 300,
            temperature: 0.3,
            ...(/2\.5-flash/.test(model)
              ? { thinkingConfig: { thinkingBudget: 0 } }
              : {}),
          },
          contents: [
            ...history.map((h) => ({
              role: h.role === "bot" ? "model" : "user",
              parts: [{ text: h.text }],
            })),
            { role: "user", parts: [{ text }] },
          ],
        }),
      },
    );
    if (!res.ok)
      throw new Error(`LLM ${res.status} ${(await res.text()).slice(0, 200)}`);
    const j = await res.json();
    return (
      j.candidates?.[0]?.content?.parts
        ?.map((p) => p.text)
        .join("")
        .trim() || ""
    );
  },
};

// Returns reply text, or null if the LLM failed (caller shows friendly fallback).
async function ask(history, text) {
  const p = providers[config.llm.provider];
  if (!p) {
    console.error(
      "LLM ERROR unknown LLM_PROVIDER:",
      config.llm.provider,
      "(use gemini, openai or mock)",
    );
    return null;
  }
  if (config.llm.provider !== "mock" && !config.llm.apiKey) {
    console.error("LLM ERROR LLM_API_KEY is not set");
    return null;
  }
  try {
    const out = await withRetry(() => p(history, text));
    if (!out) console.error("LLM ERROR empty answer from", config.llm.provider);
    return out || null;
  } catch (e) {
    console.error("LLM ERROR", config.llm.provider, e.message);
    return null;
  }
}

module.exports = { ask, providers, SYSTEM, UNCLEAR };
