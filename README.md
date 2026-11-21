# Sweet Crumbs WhatsApp Chatbot

A WhatsApp cake-shop assistant with an owner dashboard. Customers order, pay, track and chat on WhatsApp.
The owner manages orders, payments and customer chats from a web dashboard.

Stack: Node.js + Express (Vercel), Neon PostgreSQL, Meta WhatsApp Cloud API, Razorpay. No paid extras are needed.

## What it does

**Customer side (WhatsApp)**
- Order flow with Back / Cancel at every step; a stuck order is cleared after 30 minutes of silence.
- Razorpay payment link, order tracking, invoice, cancel an unpaid order.
- "HUMAN" hands the chat to the owner; "MENU" brings the bot back. STOP / START opt out and in.
- Automatic messages when the owner marks an order Paid, Preparing, Ready, Dispatched, Completed or Cancelled.

**Owner side (`/admin/dashboard`)**
- Orders with filters, search and one-click actions (Mark paid, Preparing, Ready, Dispatched, Completed, Cancel).
- Round chat icon (bottom-right) with a red badge for unread messages and alerts.
  - **Chats:** customers who asked for a human. Status Pending / Active / Resolved, unread counts, full conversation, reply box, Resolve and Reopen.
  - **Alerts:** new orders and payments, with mark-as-read.
- Updates itself every 5 seconds while the tab is open (no refresh needed).
- Replies are free inside WhatsApp's 24-hour window; outside it they go through the approved `business_first_contact` template (Marketing category, charged by WhatsApp).

## Setup

1. `npm install`
2. Copy `.env.example` to `.env` and fill it in (table below).
3. `npm run dev` for local use, or deploy to Vercel and set the same variables in Settings -> Environment Variables.
4. In Meta (WhatsApp -> Configuration) set the webhook URL to `https://YOUR-APP.vercel.app/webhook` and the verify token to your `VERIFY_TOKEN`; subscribe to `messages`.
5. In Razorpay (Settings -> Webhooks) add `https://YOUR-APP.vercel.app/razorpay/webhook`, event `payment_link.paid`, and put the secret in `RAZORPAY_WEBHOOK_SECRET`.
6. Open `https://YOUR-APP.vercel.app/admin/dashboard` and enter your `ADMIN_API_KEY`.

## Environment variables

| Variable | Needed | What it is |
|---|---|---|
| `META_ACCESS_TOKEN` | yes | WhatsApp system-user token |
| `PHONE_NUMBER_ID` | yes | WhatsApp phone number ID |
| `VERIFY_TOKEN` | yes | Any long random text; must match Meta's webhook setting |
| `APP_SECRET` | yes | Meta app secret; used to check webhook signatures |
| `ADMIN_API_KEY` | yes | Long random password for the dashboard |
| `DATABASE_URL` | yes on Vercel | Neon connection string |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | for real payments | Without them local testing uses a fake link; production refuses to send fake links |
| `RAZORPAY_WEBHOOK_SECRET` | for auto "Paid" | Same secret as in the Razorpay webhook. Unset = webhook answers 503 |
| `BUSINESS_NAME` | optional | Shown in the dashboard and template messages |
| `CUSTOMER_STATUS_MESSAGES` | optional | `off` stops automatic order-status messages |
| `SESSION_TIMEOUT_MS` | optional | Stuck-order timeout; default 1800000 (30 min) |
| `GRAPH_API_VERSION` | optional | Default in `.env.example` |
| `REQUIRE_SIGNATURE` | local only | `false` skips webhook signature checks; never in production |
| `DB_DRIVER`, `DB_PATH` | local only | `sqlite` and a file path for local development |
| `LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL`, `LLM_BASE_URL` | optional | Free-text answers; `mock` by default |

## Everyday use

- **Tests:** `npm test` (the Postgres test is skipped unless `TEST_DATABASE_URL` is set; add `PGSSL=disable` for a local database without TLS).
- **Backup:** `npm run backup` saves `backups/<date>/backup.json` and `orders.csv` from your Neon database. Run it weekly and before big changes. The folder holds customer data: keep it private (it is git-ignored).
- **Restore:** import the JSON rows back with your own SQL tool, or ask a developer; the backup is a plain read-only export.

## How it is built

- `src/controllers/webhook.controller.js` receives WhatsApp events. All work finishes before the 200 reply (Vercel freezes the function afterwards). Each WhatsApp message id is processed once, and messages older than 5 minutes are ignored.
- `src/services/chatbot.service.js` holds the conversation flow; `whatsapp.service.js` sends messages; `orderstatus.service.js` sends status updates; `payment.service.js` makes payment links.
- `src/routes/admin.routes.js` is the dashboard API; every route except the page itself needs the `x-admin-api-key` header. Ten wrong keys lock an address for 15 minutes.
- `src/routes/razorpay.routes.js` checks Razorpay's signature, matches the amount, and marks the order paid once.
- Storage: `postgres.storage.js` (Neon) and `sqlite.storage.js` (local). Tables are created automatically on the first request.
- `src/views/dashboard.js` is one self-contained page. Customer text is always shown as plain text, never as HTML.
- Live updates: the page asks `/admin/events` every 5 seconds and reloads only what changed.

## Troubleshooting

| Problem | Check |
|---|---|
| Bot does not reply | Vercel logs; webhook URL and verify token in Meta; `APP_SECRET`; token expired |
| Dashboard says "Wrong admin key" | `ADMIN_API_KEY` in Vercel matches what you type; after 10 wrong tries wait 15 minutes |
| Dashboard shows an error after a deploy | Vercel logs, search `HTTP ERROR`; make sure all files from the update were replaced |
| Payment not marked Paid automatically | Razorpay webhook delivery log: 401 = secret mismatch, 503 = `RAZORPAY_WEBHOOK_SECRET` missing |
| Customer not told about a status change | Their last message was over 23 hours ago (WhatsApp window closed), or they sent STOP |
| Reply to customer sent as a template | The 24-hour window is closed; the dashboard says so above the reply box |
| Payment link fails | Vercel logs, search `RAZORPAY ERROR` |

## Safety notes

- Never commit `.env` or the `backups/` folder.
- Rotate `ADMIN_API_KEY` and the Meta token if they were ever shared.
- Free-form WhatsApp messages only work within 24 hours of the customer's last message; this app respects that and STOP requests.