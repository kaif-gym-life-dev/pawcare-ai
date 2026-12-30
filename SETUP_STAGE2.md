# 🚀 Stage 2 Setup — Supabase + Razorpay (₹99) + Gemini AI

Code is ready (auth, cloud sync, `/api/razorpay-order`, `/api/razorpay-verify`, `/api/razorpay-webhook`, `/api/symptom-ai`).
You only need these **one-time paste steps** — no secret ever goes into GitHub or chat.

## Step 1 — Create database tables (Supabase, 2 min)
1. Supabase dashboard → your `pawcare-ai` project → **SQL Editor** → **New query**
2. Paste the **entire** contents of `supabase/schema.sql` → click **Run**
3. Success message → left sidebar **Table Editor**: you should see `user_data`, `subscriptions`, `payments`

## Step 2 — Put your publishable key in the website (public-safe)
1. Open `js/config.js` locally and replace `PASTE_YOUR_PUBLISHABLE_OR_ANON_KEY_HERE` with your
   **anon public / publishable key** (Supabase → Settings → API). URL is already filled in.
2. This key is safe to commit — Row Level Security protects data. Never put other secrets here.

## Step 3 — Vercel Environment Variables (contains ALL secrets)
Vercel → your project → **Settings → Environment Variables** → add each (Production + Preview):

| Name | Value (from your private files) |
|---|---|
| `SUPABASE_URL` | `https://ggavqitvtpklpwgwxtup.supabase.co` |
| `SUPABASE_ANON_KEY` | your publishable/anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Settings → API → **service_role secret** 🔒 |
| `RAZORPAY_KEY_ID` | **TEST** key id first (`rzp_test_...`) |
| `RAZORPAY_KEY_SECRET` | **TEST** secret 🔒 |
| `GEMINI_API_KEY` | your Gemini key 🔒 |
| `RAZORPAY_WEBHOOK_SECRET` | any strong random string you invent now, e.g. `pawcare-wh-2026-xxxx` 🔒 |

Then **Deployments → ⋯ → Redeploy** (env changes need a redeploy).
🔒 Never screenshot the Variables page with values completed.

## Step 4 — Razorpay webhook (so payments activate even if browser closes)
1. Razorpay Dashboard → **Settings → Webhooks** → **Add Webhook** (do in **Test Mode**, then repeat in **Live Mode**)
2. URL: `https://pawcare-ai-ten.vercel.app/api/razorpay-webhook`
3. Secret: the same `RAZORPAY_WEBHOOK_SECRET` value from Step 3
4. Events: tick **`payment.captured`** and **`order.paid`**
5. Create → it should show delivered/active after a test payment

## Step 5 — Push code & deploy
Commit/push the changed files (`index.html`, `js/config.js`, `js/cloud.js`, `js/app.js`,
`api/*`, `vercel.json`, `supabase/schema.sql`) to GitHub `pawcare-ai`.
Vercel auto-deploys. Wait for **Ready** (~1 min).

## Step 6 — Test with TEST keys (no real money)
1. Open your site → **Login/Sign up** with email+password → confirm email via inbox link → login
2. Add a pet, tick **Sync/cloud** behaviour: reload page — pet data should remain (cloud copy)
3. **Symptom Checker** → run a check → rule result appears; Gemini suggestion card may appear below it
   (if not, check `GEMINI_API_KEY` in Vercel — fallback still works)
4. **Plan ₹99 → Pay** → Razorpay checkout opens → test card: `4111 1111 1111 1111`, future expiry, any CVV
   (or test UPI `success@razorpay`)
5. Verify in Supabase Table Editor: `subscriptions` row = pro/active, `payments` row = captured.
   Sidebar should show 👑 Pro.

## Step 7 — Go Live (after test passes)
1. Vercel env vars: replace `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` with the **LIVE** values from your downloaded file
2. Redeploy. Make sure the **Live-mode webhook** from Step 4 exists.
3. Do one real ₹99 payment yourself → refund it from Razorpay Dashboard → Transactions if needed.

## Troubleshooting
- **"Server payment config missing"** → env var missing/misnamed, or no redeploy after adding. Check spelling exactly.
- **Checkout opens but Pro not activating** → check `subscriptions` table; then Vercel → Logs for `/api/razorpay-verify`; confirm webhook deliveries in Razorpay → Webhooks.
- **Login says "Invalid API key" / app falls back to demo** → publishable key placeholder still in `js/config.js`, or wrong project key.
- **Signup email never arrives** → Supabase → Authentication → Emails logs; check spam. Free tier sends from Supabase's mailer (rate-limited) — fine for launch testing, custom SMTP later.
- **AI card never appears** → `/api/symptom-ai` returning fallback: Gemini key missing/invalid-quota. Rule-based result still protects users.

## Notes
- Pro = **30 days (₹99) / 365 days (₹999)** from payment, manual renewal (no auto-debit mandate in v1).
- Expiry is enforced on next cloud login (subscription `current_period_end` checked in `cloudLoadOrMigrate`).
- Demo-login users still use the old local demo checkout on purpose.
