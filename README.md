# Sweet Crumbs WhatsApp AI Chatbot (Node.js + Express)

A WhatsApp chatbot for a cake shop. It is a Node.js rebuild of the n8n workflow "Sweet Crumbs - WhatsApp Live Tap".

**How it works (simple):**
- Tap menus, order steps, prices, tracking, invoice and cancel are done by normal code (fast, free, always correct).
- The AI (LLM) is used only for free-text questions the code does not understand. This saves cost.
- Orders and chat state are stored in a local SQLite file (`data/chatbot.db`).

## What you need
- Windows 10/11, **Node.js 22.5 or newer** (https://nodejs.org, choose LTS 22 or higher). Check: `node -v`
- VS Code (https://code.visualstudio.com)
- A Meta developer app with WhatsApp (test number is fine)
- (Optional) an LLM API key (Gemini or any OpenAI-compatible) and Razorpay test keys

## 1. Windows setup (step by step)
1. Unzip `whatsapp-ai-chatbot.zip` to e.g. `C:\projects\whatsapp-ai-chatbot`.
2. VS Code: File > Open Folder > choose that folder.
3. Open the terminal: Terminal > New Terminal (PowerShell is fine).
4. Install: `npm install`
5. Copy the settings file: `copy .env.example .env`
6. Open `.env` and fill the values (see table below). Never share this file.
7. Run the tests: `npm test` (all should pass; they use fake data, no internet needed).
8. Start: `npm start` — you should see `Listening on http://localhost:3000`.
9. Open http://localhost:3000/health in the browser. You should see `{"ok":true}`.

### .env values
| Name | What to put |
|---|---|
| PORT | 3000 |
| META_ACCESS_TOKEN | System User permanent token (Meta Business Settings > System users) |
| PHONE_NUMBER_ID | WhatsApp > API Setup page |
| VERIFY_TOKEN | Any long random text you invent (must match Meta's webhook page) |
| APP_SECRET | App settings > Basic > App secret |
| GRAPH_API_VERSION | v25.0 (v26.0 is also available; v25.0 is supported until 2028) |
| REQUIRE_SIGNATURE | true (use false only for Postman tests) |
| LLM_PROVIDER | `mock` (no AI, free), `gemini`, or `openai` (any OpenAI-compatible API) |
| LLM_API_KEY, LLM_MODEL, LLM_BASE_URL | From your LLM provider. BASE_URL only for `openai` type |
| RAZORPAY_KEY_ID / SECRET | Optional. Empty = a fake test link is shown |

## 2. Public HTTPS URL for local testing (tunnel)
Meta cannot reach `localhost`. Use a tunnel while your server runs:
- Cloudflare: install `cloudflared`, then `cloudflared tunnel --url http://localhost:3000`
- or ngrok: `ngrok http 3000`

Copy the `https://....` address it prints. Note: free tunnel URLs change every restart, so update Meta each time.

## 3. Meta configuration
1. developers.facebook.com > your app > WhatsApp > Configuration.
2. Callback URL: `https://YOUR-TUNNEL-URL/webhook`
3. Verify token: the same as `VERIFY_TOKEN` in `.env`. Click Verify and save (server must be running).
4. Under Webhook fields, subscribe to **messages**.
5. Make sure your app is subscribed to your WhatsApp Business Account. If real messages do not arrive (this happened in the n8n setup), run (replace values, keep your token private):
   `POST https://graph.facebook.com/v25.0/<WABA_ID>/subscribed_apps` with header `Authorization: Bearer <token>`.
6. On the test number you can only message up to 5 verified recipient numbers.

## 4. Real WhatsApp test
1. Server + tunnel running, `REQUIRE_SIGNATURE=true`.
2. From a verified phone, send `hi` to the test number. You should get the "Choose option" list.
3. Try: Browse Cakes, Check Prices, Place an Order (full flow), Track My Order, cancel, `HUMAN`, a past date like `01/01/2020`, quantity `50`.
4. Watch the terminal logs. A "send failed" log shows the Graph API error text.

Remember: free-form replies only work inside the 24-hour window after the customer's last message. Messages outside it need approved templates (not built here).

## 5. Project structure
```
src/server.js                      Express app
src/config/env.js                  Reads .env
src/routes/webhook.routes.js       GET (verify) + POST (events)
src/controllers/webhook.controller.js  Signature check, dedupe, status events
src/handlers/{text,interactive,media}.handler.js
src/services/chatbot.service.js    Business logic (menus, order flow, tracking, cancel)
src/services/llm.service.js        LLM adapter: mock | gemini | openai-compatible
src/services/whatsapp.service.js   Graph API sender, buttons/lists, retries
src/services/payment.service.js    Razorpay payment link (paise = rupees x 100)
src/services/storage.service.js    SQLite (node:sqlite)
tests/                             26 tests (node:test)
postman/                           Postman collection
examples/                          Sample webhook payloads and mock API responses
```

## 6. Features
Same as the n8n bot: main menu list, catalogue, prices, ordering (flavour, size, quantity 1-10, name, 10-digit mobile, dd/mm/yyyy date with past-date block, time with AM/PM, pickup/delivery, address, cake message), summary with Yes/Cancel, payment link, tracking and invoice (Order ID + mobile must match), cancel only while payment is Pending, duplicate-order guard, duplicate-message filter, HUMAN (honest: no fake owner alert), friendly error message, bounded retries.

## 7. Costs (typical, check current prices)
- Node server: free locally; a small cloud server costs a few dollars/month.
- WhatsApp: replies inside 24h to a customer message are free; business-started template messages are charged per message by Meta.
- LLM: only used for unknown free text, with a short prompt and the last 6 messages, so it is small. Gemini has a free tier (can be slow or rate-limited).
- Razorpay: per-transaction fee when customers pay.

## 8. Limits (be honest)
- Payment status is NOT automatic. The owner must set Paid manually (a Razorpay webhook is not built).
- The owner/chef Google Sheets are replaced by SQLite; there is no owner dashboard yet. View data with any SQLite viewer (e.g. DB Browser for SQLite).
- Sessions are kept in SQLite, but one server only (no clustering).
- Images/voice are not understood.
- The LLM is not allowed to create orders; this is deliberate.
- `node:sqlite` is marked experimental in Node 22 (works fine; the warning is hidden).

## 9. Troubleshooting
- `Missing in .env: ...` — fill those names in `.env`.
- Verify fails in Meta — server not running, wrong tunnel URL, or VERIFY_TOKEN mismatch.
- 401 on POST — APP_SECRET wrong (or Postman test without `REQUIRE_SIGNATURE=false`).
- Bot silent — check logs for "send failed": expired token (#190), recipient not in allowed list (#131030), outside 24h window (#131047).
- `node:sqlite` not found — update Node to 22.5+.


## Production safety notes

- Keep `REQUIRE_SIGNATURE=true` in production. Startup validation rejects `REQUIRE_SIGNATURE=false` when `NODE_ENV=production`.
- `/health` checks SQLite readiness and returns HTTP 503 if the database check fails.
- When `NODE_ENV=production`, missing Razorpay credentials cause payment-link creation to fail safely; the app will not send the example.com test payment link to a real customer. Configure and test Razorpay before accepting real orders.
- This project does not yet implement a signature-verified Razorpay payment webhook. Payment status must remain pending until the shop owner verifies payment or a verified payment integration is added. Do not advertise automatic payment confirmation.
- The SQLite database contains personal customer/order data. Do not include `data/chatbot.db`, `.env`, logs, or real customer data in client delivery packages. Configure encrypted backups, access restrictions, retention, and deletion procedures before production use.


## 10. Owner-initiated messages and bulk broadcasts

The owner API is protected by `ADMIN_API_KEY` (header `x-admin-api-key`). Set a long random value in `.env` before restarting the server. Never expose this key in a public frontend or commit `.env`.

**Important:** outside the 24-hour customer-service window, WhatsApp requires an approved message template. Create/approve templates in WhatsApp Manager first. The API sends template messages only; it does not bypass Meta rules. Marketing messages must only go to customers who explicitly opted in. The current customer list is derived from order history and does NOT prove marketing consent.

- `GET /admin/customers` — list distinct customer phone numbers found in orders.
- `POST /admin/messages/send` — send one approved template.
- `POST /admin/messages/broadcast` — send the same approved template to 1-100 unique phone numbers sequentially.

Example single send:
```json
{
  "to": "919876543210",
  "templateName": "order_update",
  "language": "en_US",
  "bodyParams": ["Asha", "O-1001"]
}
```

Example bulk utility broadcast:
```json
{
  "purpose": "utility",
  "phones": ["919876543210", "919812345678"],
  "templateName": "order_update",
  "language": "en_US",
  "bodyParams": ["Asha", "O-1001"]
}
```

For marketing broadcasts, additionally set `"purpose": "marketing"` and `"marketingOptInConfirmed": true` ONLY after independently verifying every recipient opted in. This confirmation is an owner assertion, not an automated consent database.

Use Postman with `POST http://localhost:3000/admin/messages/send` or `/admin/messages/broadcast`, `Content-Type: application/json`, and `x-admin-api-key: YOUR_ADMIN_API_KEY`. The send API returns per-recipient Graph API success/failure; acceptance by Meta is not proof of delivery. Delivery status arrives separately through the existing webhook.
