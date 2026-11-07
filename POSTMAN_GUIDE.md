# Postman Testing Guide

1. Open Postman > Import > choose `postman/whatsapp-ai-chatbot.postman_collection.json`.
2. In `.env` set `REQUIRE_SIGNATURE=false` (Postman cannot create Meta's signature easily). Restart `npm start`.
3. Collection variables: `baseUrl` = http://localhost:3000, `verifyToken` = your VERIFY_TOKEN.
4. Run in order:
   - **Health** → 200 `{"ok":true}`
   - **Verify webhook (correct token)** → 200, body `12345`
   - **Verify webhook (wrong token)** → 403
   - **Text message: hi** → 200 immediately. Check the terminal log.
   - **Button tap / List tap / Status event** → 200
5. Important:
   - Each message has an `id` (e.g. `wamid.TEST_TEXT_001`). Sending the same id twice is ignored on purpose (duplicate filter). Change the id to send again.
   - The bot's replies go to Meta's Graph API, so with fake credentials you will see `send failed` in the log. The webhook still returns 200. That is expected. With real credentials, the reply arrives on the phone.
6. To test the signature, keep `REQUIRE_SIGNATURE=true` and use `npm test` (it signs requests correctly).
7. Set `REQUIRE_SIGNATURE=true` again before going live.
