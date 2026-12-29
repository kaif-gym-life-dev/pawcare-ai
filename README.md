# 🐾 PawCare AI — SaaS Pet Care Tool (₹99/month)

**Log symptoms → know if it's serious or small · Diet & weight checker · Wash schedule · Daily care reminders**
Responsive web app for mobile + Windows/desktop. No build step — deploys on Vercel free tier with a `*.vercel.app` link, no custom domain needed.

## Features
- **Animated home screen** — CSS/SVG dog & cat (wagging tail, blinking eyes, waving paw, floating hearts/ball), Dog/Cat toggle, speech bubble
- **AI Symptom Checker** — 18 symptoms, severity scoring + red flags → 🟢 LOW / 🟠 MEDIUM / ⚠️ HIGH / 🚨 URGENT with home-care steps vs "visit vet today", possible causes, printable report
- **Diet & Weight Checker** — breed ideal weights (Labrador 28kg, Pug 7kg…), under/healthy/over/obese status, daily kcal (≈70·kg^0.75×factor), grams/cups, veg/non-veg, puppy/adult/senior meal timetable
- **Wash & Grooming** — coat-based schedule (short/long/double/sensitive/cat/bird/rabbit), next-wash countdown, 6-step checklist, bath history
- **Care Reminders** — daily checklist with progress %, vaccination/deworming/flea reminders, custom reminders
- **My Pets** — add/edit/delete pets, weight log + progress chart
- **Pricing** — Free trial (3 checks, 1 pet) → **Pro ₹99/month** or ₹999/year, demo UPI checkout with invoice

> ⚠️ Guidance only, not veterinary diagnosis. Red flags (breathing trouble, seizure, blood, not urinating) always escalate to URGENT.

## Run locally
Open `index.html` in a browser, or serve it:
```
npx serve .
# or: python -m http.server 8000
```
Demo login: click **Try demo account** in the app (seeds a demo dog "Bruno").

## Deploy on Vercel (free, no domain)
1. Push this `petcare-saas` folder to a new GitHub repo.
2. Go to [vercel.com](https://vercel.com) → **Add New → Project** → Import your repo.
3. Framework preset: **Other**. Leave defaults. Click **Deploy**.
4. Done — you get `https://your-project.vercel.app`. Share that link anywhere.
5. Optional later: add a custom domain in Vercel → Settings → Domains.

`vercel.json` is already included (SPA rewrite + headers).

## Tech
Vanilla HTML/CSS/JS (`index.html`, `css/styles.css`, `js/app.js`, `js/data.js`) · localStorage demo DB · No dependencies → fast & free to host.

## Before real launch (Roadmap)
1. **Real users/DB:** replace localStorage in `js/app.js` (`store` object) with Firebase Auth + Firestore, or Supabase.
2. **Real payments:** Razorpay (UPI/cards) — replace `payNow()` demo with Razorpay Checkout; verify webhook signature server-side; store subscription status + renewal dates.
3. **Real AI:** send symptom answers to an LLM API (OpenAI/Gemini) with a strict medical-safety prompt + vet escalation rules; keep the red-flag logic as a safety layer. Add disclaimers & vet-consult CTA.
4. **Reminders:** push notifications (Web Push / WhatsApp via Twilio) for vaccine/wash dates.
5. **SEO:** add Open Graph tags + screenshots for sharing; connect custom domain when ready.
6. **Legal:** Terms/Privacy pages, "not a substitute for vet care" disclaimer (already on symptom results).

## Pricing model baked in
₹99/month · ₹999/year teaser · Free 7-day/3-check trial — change constants in `js/app.js` (`FREE_CHECKS`, `payNow amounts`, pricing HTML).
