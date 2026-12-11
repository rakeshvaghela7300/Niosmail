# NIOSMAIL backend starter

This is a low-cost **development starter**, not a live public mail service yet.

## What works locally
- A visitor chooses a custom email name.
- The server creates a unique inbox record (duplicate names are rejected).
- Inbox messages can be listed.
- Inboxes expire after the configured number of hours (default 24).
- A protected inbound webhook can accept normalized messages for testing/provider integration.
- The page is connected to the backend API.

## Requirements
- Node.js 20 or newer
- npm

## Run on your computer
1. Extract this ZIP.
2. Open a terminal in the extracted `niosmail-backend` folder.
3. Run `npm install`.
4. Copy `.env.example` to `.env`.
5. Change `INBOUND_WEBHOOK_SECRET` to a long random value.
6. Run `npm start`.
7. Open `http://localhost:3000`.

The default domain is `local.test`. It is only a development placeholder and cannot receive public email.

## Test an incoming message locally
Create an inbox in the website, for example `rahul123@local.test`. Then send a test request to the local server:

```bash
curl -X POST http://localhost:3000/api/inbound \
  -H "Content-Type: application/json" \
  -H "x-niosmail-secret: YOUR_LONG_SECRET_FROM_ENV" \
  -d '{"to":"rahul123@local.test","from":"sender@example.com","subject":"Test OTP","text":"Your test code is 123456"}'
```

Refresh the inbox in the browser. This simulates an inbound email; it does **not** connect to the public email network.

## Before going live
1. Buy and control `niosmail.com` (check availability and naming/trademark risks first).
2. Choose an inbound email provider that supports catch-all / inbound routing and webhooks.
3. Configure MX records and the provider's inbound route for `niosmail.com`.
4. Adapt the provider's webhook payload to the normalized `/api/inbound` format and set the shared secret.
5. Deploy the app and database to a persistent host; do not use ephemeral server storage.
6. Add HTTPS, abuse monitoring, quotas, message-size limits, retention controls, backups, and a privacy notice.
7. Test deliverability, spoofing protections, domain reputation, and deletion/expiry behavior before public launch.

## Important security and product notes
- Temporary inboxes are public-by-design if someone knows the address. Do not promise confidentiality.
- This starter stores message bodies as text/HTML strings and does not sanitize/render HTML email. The UI displays text only and escapes HTML.
- It does not parse attachments, MIME, inline images, or complex email formats.
- It has basic API rate limiting, but a public launch needs stronger abuse prevention and operational monitoring.
- Do not use temporary addresses for sensitive accounts, banking, password resets, or confidential correspondence.
- This project is independent and is not affiliated with the National Institute of Open Schooling (NIOS).
