# Mon Volley — Feedback Worker (Cloudflare)

Tiny Cloudflare Worker that receives form submissions from `https://monvolley.ca` and forwards them to your verified destination inbox using Cloudflare's free **Email Sending** (`send_email` binding).

## One-time setup

1. **Onboard `monvolley.ca` in Cloudflare Email Sending**
   - In Cloudflare Dashboard → **Email → Email Sending**, click **+ Onboard Domain** and select `monvolley.ca`.
   - Verify your destination email address under **Email → Email Routing → Destination addresses** (if not already verified).

2. **Deploy the Worker**
   ```bash
   cd workers/feedback
   npx wrangler deploy
   ```
   Cloudflare automatically creates the `feedback.monvolley.ca` DNS record and TLS certificate from `wrangler.jsonc`.

3. **Set your destination inbox secret** (never committed to git)
   ```bash
   npx wrangler secret put TO_EMAIL
   ```
   Enter the verified destination email address where you want to receive feedback (e.g. your personal Gmail).

4. **Test**
   Open `https://monvolley.ca`, click **Signaler une erreur / envoyer une idée** in the footer, and submit a test message.

## Local testing

To test against the live frontend running on `http://localhost:5173`:

1. Temporarily include `http://localhost:5173` in `ALLOWED_ORIGINS` (or set it in `.dev.vars` alongside `TO_EMAIL=...`).
2. Start the site with `VITE_FEEDBACK_URL=http://localhost:8787 npm run dev` and the Worker with `npx wrangler dev` in `workers/feedback/`.
