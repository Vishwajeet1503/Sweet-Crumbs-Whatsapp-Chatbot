# Sweet Crumbs WhatsApp Chatbot

A WhatsApp cake-shop assistant with an owner dashboard. Customers order, pay, track and chat on WhatsApp.
The owner manages orders, payments and customer chats from a web dashboard, and gets sales reports on WhatsApp.

Stack: Node.js + Express (Vercel), Neon PostgreSQL, Meta WhatsApp Cloud API, Razorpay, Gemini (optional). Built to run on free tiers.

## What it does

**Customer side (WhatsApp)**
- Order flow with Back / Cancel at every step; a stuck order is cleared after 30 minutes of silence.
- Razorpay payment link, invoice, and order tracking from a list of the customer's own active orders (finished orders are hidden).
- Cancel an unpaid order, from the menu or right after tracking.
- Pickup address, opening hours and map link in order and status messages (set with `SHOP_*` variables).
- "HUMAN" hands the chat to the owner; "MENU" brings the bot back. STOP / START opt out and in.
- Automatic messages when the owner marks an order Paid, Preparing, Ready, Dispatched, Completed or Cancelled.
- Free-text questions are answered by the LLM (Gemini free tier, or a built-in mock).

**Owner side: dashboard (`/admin/dashboard`)**
- Orders with filters, search and one-click actions (Mark paid, Preparing, Ready, Dispatched, Completed, Cancel).
- Round chat icon (bottom-right) with a red badge for unread messages and alerts.
  - **Chats:** customers who asked for a human. Status Pending / Active / Resolved, unread counts, full conversation, reply box, Resolve and Reopen. A three-dot menu clears or deletes a chat.
  - **Alerts:** new orders and payments, with mark-as-read.
- Start a chat with any number: enter the number and the template values; the approved `business_first_contact` template is sent.
- Updates itself every 5 seconds while the tab is open.
- Replies are free inside WhatsApp's 24-hour window; outside it they go through the approved template (Marketing category, charged by WhatsApp).

**Owner side: WhatsApp reports**
- Message the bot from the owner's number (`OWNER_PHONE`) to get figures. Only that number is answered; everyone else gets the normal bot.
  - `today`, `yesterday`, `month`: orders, cancelled, paid orders, total earnings, money waiting for payment.
  - `total orders today`, `earnings this month` and similar phrases also work.
  - `cancelled`: cancelled order IDs today and the count this month.
  - `owner`: shows the command list.
- Earnings count orders that are Paid and not Cancelled.
- **End-of-day report:** a scheduler calls `/cron/daily` 30 minutes after closing. The owner receives the day's summary and an Excel file (`Orders-<date>.xlsx`) with one row per order: Name, Number, Order ID, Cake Flavour, Size, Price, Quantity, Payment, Order Status, Picked Up / Delivered, Cancelled, plus a total-earnings row.
- WhatsApp only allows a free message if the owner wrote to the bot in the last 24 hours. If the message is refused, the report is saved in the dashboard Alerts (and sent to Telegram if configured). Messaging the bot once a day keeps the report free.

## Setup

1. `npm install`
2. Copy `.env.example` to `.env` and fill it in (table below).
3. `npm run dev` for local use, or deploy to Vercel and set the same variables in Settings -> Environment Variables.
4. In Meta (WhatsApp -> Configuration) set the webhook URL to `https://YOUR-APP.vercel.app/webhook` and the verify token to your `VERIFY_TOKEN`; subscribe to `messages`.
5. In Razorpay (Settings -> Webhooks) add `https://YOUR-APP.vercel.app/razorpay/webhook`, event `payment_link.paid`, and put the secret in `RAZORPAY_WEBHOOK_SECRET`.
6. Open `https://YOUR-APP.vercel.app/admin/dashboard` and enter your `ADMIN_API_KEY`.
7. Daily report (optional): set `OWNER_PHONE` and `CRON_SECRET`, then create a free job at cron-job.org:
   - URL `https://YOUR-APP.vercel.app/cron/daily`, once a day at closing time + 30 minutes (India time).
   - Header `x-cron-key` = your `CRON_SECRET`.
   - Vercel's free plan only allows one imprecise daily cron, which is why an external scheduler is used.
   - Test once by hand (add `?force=1` to send again the same day):
     `curl.exe -H "x-cron-key: YOUR_SECRET" "https://YOUR-APP.vercel.app/cron/daily?force=1"`

## Environment variables

| Variable | Needed | What it is |
|---|---|---|
| `META_ACCESS_TOKEN` | yes | WhatsApp system-user token |
| `PHONE_NUMBER_ID` | yes | WhatsApp phone number ID |
| `VERIFY_TOKEN` | yes | Any long random text; must match Meta's webhook setting |
| `APP_SECRET` | yes | Meta app secret; used to check webhook signatures |
| `ADMIN_API_KEY` | yes | Long random password for the dashboard |
| `DATABASE_URL` | yes on Vercel | Neon connection string |
| `OWNER_PHONE` | for owner reports | Owner's WhatsApp number (10 digits or with country code). Only this number can ask for figures |
| `CRON_SECRET` | for the daily report | Long random text; sent by the scheduler as header `x-cron-key`. Unset = `/cron/daily` answers 401 |
| `TZ_OFFSET_MIN` | optional | Minutes ahead of UTC used for "today"; default 330 (India) |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | for real payments | Without them local testing uses a fake link; production refuses to send fake links |
| `RAZORPAY_WEBHOOK_SECRET` | for auto "Paid" | Same secret as in the Razorpay webhook. Unset = webhook answers 503 |
| `BUSINESS_NAME` | optional | Shown in the dashboard and template messages |
| `SHOP_ADDRESS`, `SHOP_MAP_LINK`, `SHOP_HOURS` | optional | Pickup details added to order and status messages |
| `DEFAULT_COUNTRY_CODE` | optional | Added to 10-digit numbers typed in the dashboard |
| `CUSTOMER_STATUS_MESSAGES` | optional | `off` stops automatic order-status messages |
| `SESSION_TIMEOUT_MS` | optional | Stuck-order timeout; default 1800000 (30 min) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | optional | Free owner alerts on Telegram, also the fallback for the daily report |
| `GRAPH_API_VERSION` | optional | Default in `.env.example` |
| `REQUIRE_SIGNATURE` | local only | `false` skips webhook signature checks; never in production |
| `DB_DRIVER`, `DB_PATH` | local only | `sqlite` and a file path for local development |
| `LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL`, `LLM_BASE_URL` | optional | Free-text answers; `mock` by default |

## Everyday use

- **Tests:** `npm test` (the Postgres test is skipped unless `TEST_DATABASE_URL` is set; add `PGSSL=disable` for a local database without TLS). The tests run on SQLite, so check any new database function in both storage files.
- **Backup:** `npm run backup` saves `backups/<date>/backup.json` and `orders.csv` from your Neon database. Run it weekly and before big changes. The folder holds customer data: keep it private (it is git-ignored).
- **Restore:** import the JSON rows back with your own SQL tool, or ask a developer; the backup is a plain read-only export.
- **Deploying:** push to GitHub; Vercel deploys on push. Wait for the deployment to show Ready before testing.

## How it is built

- `src/controllers/webhook.controller.js` receives WhatsApp events. All work finishes before the 200 reply (Vercel freezes the function afterwards). Each WhatsApp message id is processed once, and messages older than 5 minutes are ignored.
- `src/services/chatbot.service.js` holds the conversation flow; `whatsapp.service.js` sends messages, templates and documents; `orderstatus.service.js` sends status updates; `payment.service.js` makes payment links; `llm.service.js` answers free text.
- `src/services/owner.service.js` recognises the owner's number and report phrases; `stats.service.js` works out the day, month and earnings figures; `excel.service.js` builds the daily `.xlsx`.
- `src/routes/admin.routes.js` is the dashboard API; every route except the page itself needs the `x-admin-api-key` header. Ten wrong keys lock an address for 15 minutes.
- `src/routes/cron.routes.js` is the scheduler endpoint (`x-cron-key` header). It sends one report per day.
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
| Payment link fails | Vercel logs, search `RAZORPAY ERROR`. A 429 on a test account means the test-link limit is reached |
| Customer not told about a status change | Their last message was over 23 hours ago (WhatsApp window closed), or they sent STOP |
| Reply to customer sent as a template | The 24-hour window is closed; the dashboard says so above the reply box |
| Owner sends `today` and gets a normal bot reply | `OWNER_PHONE` is missing or different from the sending number; redeploy after changing it |
| `/cron/daily` returns `Cannot GET` | The latest code is not deployed; push and wait for Ready |
| `/cron/daily` returns 401 | `CRON_SECRET` in Vercel differs from the `x-cron-key` header |
| `/cron/daily` returns `Report failed` | Vercel logs, search `daily report failed`; the line shows the cause |
| Report says `whatsapp:false` or no message arrives | The owner has not messaged the bot in 24 hours; send `today` first. The report is still in dashboard Alerts |
| Report ran but no Excel file | No orders that day, or see `DAILY EXCEL FAILED` in the logs |
| Report says `already_sent` | One report per day; add `?force=1` to send again when testing |
| In PowerShell, `curl` gives a Headers error | Use `curl.exe` instead of `curl` |

## Safety notes

- Never commit `.env` or the `backups/` folder.
- Use a long random `CRON_SECRET` and `ADMIN_API_KEY`; anyone with the cron secret can trigger the report.
- Rotate `ADMIN_API_KEY`, `CRON_SECRET` and the Meta token if they were ever shared.
- Sales figures are sent only to `OWNER_PHONE`.
- Free-form WhatsApp messages only work within 24 hours of the customer's last message; this app respects that and STOP requests.
