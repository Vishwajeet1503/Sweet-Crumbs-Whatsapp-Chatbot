# Upgrade Progress — Sweet Crumbs WhatsApp Chatbot

## Checkpoint
- **Stage:** First safety hardening pass / baseline verification
- **Date:** 2026-10-28
- **Status:** Baseline test run blocked by missing dependencies; dependency installation did not complete in the available execution window.
- **Scope:** Local source review only. No WhatsApp messages sent, no paid APIs called, and no deployment or external configuration changed.

## Repository received
- Node.js / Express application; package requires Node.js >= 22.5.
- SQLite persistence via `node:sqlite`.
- Meta WhatsApp Cloud API webhook handling.
- Optional LLM providers and optional Razorpay payment links.
- Test files: `tests/chatbot.test.js`, `tests/webhook.test.js`, `tests/whatsapp.test.js`.
- ZIP contains `data/chatbot.db` (preserved; do not overwrite or publish it).

## Baseline checks
- Runtime detected in this environment: Node.js v22.16.0.
- `npm test` could not load test modules because `dotenv` was not installed (`MODULE_NOT_FOUND`).
- `npm ci --ignore-scripts --no-audit --no-fund` did not complete in the available execution window. Therefore no test pass/fail result about application behavior can be claimed.

## Findings to verify / prioritize
1. **Webhook processing reliability:** `receive()` sends HTTP 200 before processing messages, then awaits processing in the same request. If processing fails after acknowledgement, Meta may not retry; durable job queue/retry handling is not present.
2. **Idempotency behavior:** `processMessage()` marks an inbound message as seen before handling it. A failure after marking it can cause retries to be ignored for up to seven days.
3. **Order/payment lifecycle:** payment status updates are stored from webhook status events, but the reviewed code does not establish a verified Razorpay payment-link webhook flow. Do not treat a payment as confirmed without signature-verified provider events.
4. **Operational health:** `/health` reports `{ ok: true }` without checking database readiness.
5. **Data handling:** SQLite stores phone numbers, customer names, addresses, order details, and message history. Production deployment needs documented retention, backups, access controls, and privacy/deletion procedures.
6. **Baseline testing is outstanding** until dependencies can be installed and the full test suite can run.

## Safety / preservation
- Original uploaded ZIP is untouched.
- Working extraction is separate from the original.
- Do not include real `.env` files, API secrets, customer databases, or logs in a client-facing ZIP.
- Do not describe this build as production-ready until changes are implemented and the relevant tests and deployment checks pass.

## User-provided live test evidence
- User reports the bot receives real WhatsApp messages through the Meta webhook and correctly replies with menu options/lists. This confirms the tested end-to-end inbound/outbound path in their current environment, but it does not replace regression, failure, security, or payment-verification tests.

## Changes made in this pass
1. `/health` now checks SQLite readiness and returns 503 if the database is unavailable.
2. Production startup validation rejects `REQUIRE_SIGNATURE=false`.
3. Missing Razorpay credentials no longer produce an example.com payment link when `NODE_ENV=production`; test/development behavior is retained.
4. Added regression tests for health response and production payment-link safety.
5. Added production safety notes to README.

## Verification status
- `node --check` passed for changed source files.
- `npm test` remains blocked because `dotenv` is unavailable in the local `node_modules`; `npm ci --ignore-scripts --no-audit --no-fund` timed out in this environment. No claim is made that the test suite passes.
- No live WhatsApp messages sent by this upgrade process. No paid APIs called. No deployment or external configuration changed.

## Next checkpoint
1. Install dependencies on the user's machine with `npm ci`.
2. Run `npm test` and fix any regressions.
3. Next high-priority work: durable webhook processing/idempotency and a signature-verified Razorpay payment webhook, with tests before production rollout.
4. Package a client-safe ZIP without the live SQLite database or secrets.
