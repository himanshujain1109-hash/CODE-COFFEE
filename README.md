# WorkSphere · PayNudge

**"Tu kaam kar, paise hum maangenge."**
A full-stack career and freelancer command center featuring **PayNudge** (automated invoice nudges, UPI QR checkout, MSMED Section 16 interest & legal notice PDFs), **Notification Centre**, **Application Tracker**, **Live Job Finder**, and a **Deterministic Resume Analyzer**.

---

## Key Features (Zero Paid Services Required)

### 1. PayNudge — Automated Invoice Recovery
- **Client & Invoice Management**: Create clients with Reliability Scores (`Reliable` / `Watch` / `Risky`), track invoices, and monitor the live **Money stuck** counter.
- **Public Mobile Checkout (`/pay/[token]`)**: No-login, mobile-first payment page with UPI QR code (`qrcode`), `upi://pay` deep link, **"I have paid"**, **"I can't pay today"** (promise-to-pay up to 14 days), and opt-out support.
- **Automated Nudge Engine**: Scheduled (`node-cron`) and manual **"Run nudges now"** engine with 4 staged reminders + 1 broken-promise follow-up, tone rewriting (`Polite` / `Neutral` / `Firm`, Gemini free tier or built-in templates), Gmail SMTP email delivery (or simulated preview), and `wa.me` WhatsApp preview cards.
- **MSMED Act & Legal Notice PDF**: Pure interest calculator (`lib/interest.js`) comparing contractual late fees vs. MSMED Act Section 16 (3x RBI bank rate compounded monthly after 45 days) + downloadable 15-day demand Legal Notice PDF (`pdf-lib`).
- **Demo Mode**: Fast-forward simulated clock (`+1d`, `+7d`, `+15d`, `0d`), **Reset demo data** (seeds Riya Sharma's studio with 6 clients & ₹85,000 stuck), and a 6-step **Hackathon Demo Script**.

### 2. Notification Centre & Application Alerts
- **Live Bell Dropdown**: Unread count badge, 15s polling, outside-click & `Escape` support, mark-as-read & navigate, and `"Mark all as read"`.
- **Multi-Channel Status Alerts**: Updating an application status (`Applied` → `In review` → `Interview` → `Offer` → `Rejected`) fires in-app notifications, optional Gmail SMTP emails (or simulated preview), and `wa.me` links to your configured WhatsApp number.
- **Global Search**: Instant search across invoices, clients, applications, and jobs.

### 3. Deterministic Resume Analyzer
- Supports `.txt`, `.pdf` (`pdf-lib`/text extraction), `.docx`, and pasted text (max 5 MB), with clear scanned-PDF error handling.
- Detects sections, categorized skills (with aliases like `js` → `JavaScript`), measurable outcomes vs. weak bullets, ATS checks, `0–100` score breakdown, **Job Description** keyword matching, optional **Enhance with AI** (`GEMINI_API_KEY`), per-user saved analyses, and a **Freelancer tip** CTA linking to PayNudge.

---

## Project Structure
- `WorkSphere-Frontend/` — Static HTML/CSS/JS workspace & `/pay/[token]` checkout (`index.html`, `pay.html`, `styles.css`, `app.js`, `api.js`)
- `WorkSphere-Backend/` — Express REST API, cron nudge engine, PDF & QR generators (`src/server.js`, `src/db.js`, `src/nudges.js`, `src/lib/`)
- `supabase/schema.sql` — Postgres schema & RLS policies for Supabase persistence
- `api/index.js` & `vercel.json` — Single-project Vercel serverless entrypoint and rewrites

---

## Local Setup

### 1. Prerequisites
- Node.js `>= 18.0.0`
- npm (or bun)

### 2. Install Dependencies
```bash
npm install
npm --prefix WorkSphere-Backend install
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env` (and/or `WorkSphere-Backend/.env`):
```bash
cp .env.example WorkSphere-Backend/.env
```
All features work **out-of-the-box in-memory / simulated mode** with no API keys. Optionally configure:
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `AUTH_SESSION_SECRET` for Postgres persistence (run `supabase/schema.sql` in your Supabase SQL Editor first).
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` (or `RESEND_API_KEY`) for real email delivery.
- `GEMINI_API_KEY` for optional AI tone rewriting & resume bullet enhancement.

### 4. Start the App
```bash
npm start
```
Open **`http://localhost:5000`** in your browser.

---

## Scripts & Verification
```bash
npm run lint   # Syntax-checks all backend & frontend JS files
npm test       # Runs unit test suite (auth, interest/MSMED, resume analyzer, scroll-spy, validation)
```

---

## Deploy to Vercel
1. Push changes to GitHub.
2. Import the repository in Vercel with **Root Directory** set to `./`.
3. Add your desired environment variables in Vercel Project Settings.
