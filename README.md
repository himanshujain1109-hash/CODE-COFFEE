# WorkSphere

**One calm workspace for opportunities, invoices, and your resume.**

WorkSphere is a full-stack career and freelancer platform. It helps students and freelancers find jobs, track applications, analyze their resume, and get paid on time through **PayNudge**, a smart invoice-reminder system with UPI payment links.

The frontend is a static site (HTML, CSS, vanilla JavaScript) and the backend is an Express REST API. Both run locally with one command and deploy to Vercel as a single project.

---

## Table of Contents

1. [Features](#features)
2. [Tech Stack](#tech-stack)
3. [Project Structure](#project-structure)
4. [Getting Started](#getting-started)
5. [Environment Variables](#environment-variables)
6. [API Reference](#api-reference)
7. [Database (Supabase)](#database-supabase)
8. [How PayNudge Works](#how-paynudge-works)
9. [Security Notes](#security-notes)
10. [Testing and Checks](#testing-and-checks)
11. [Deployment (Vercel)](#deployment-vercel)
12. [Limitations](#limitations)

---

## Features

### 1. PayNudge: get paid on time
- Create invoices for clients and track them as **Pending**, **Overdue**, **Awaiting Confirmation**, or **Paid**
- Automatic **late-fee calculation** based on days overdue and a monthly rate (with MSME-style interest support)
- A scheduler (`node-cron`) that generates reminder **nudges** in escalating tones:
  - Friendly reminder (3 days before due)
  - Polite reminder (due day)
  - Neutral status check
  - Firm follow-up (7 days after due)
  - Formal notice (15 days after due)
  - Promise follow-up
- Rewrite and edit any nudge draft before sending
- Public **payment page** per invoice (`/pay/:token`) with a **UPI deep link** (`upi://pay?...`) and QR code
- Clients can **promise a date**, **mark as paid**, or **opt out** of reminders
- Downloadable **legal notice PDF** for seriously overdue invoices
- Email delivery through **Resend** or **Gmail SMTP**, with a safe simulated mode when no credentials are set
- Invoice event history and in-app notifications

### 2. Find opportunities
- Live job listings from free public APIs, with **no API key required**:
  - [Jobicy](https://jobicy.com/api/jobs)
  - [Remotive](https://remotive.com/api/remote-jobs)
  - [Arbeitnow](https://www.arbeitnow.com/api/job-board-api)
- Optional **Adzuna India** listings when `ADZUNA_APP_ID` and `ADZUNA_APP_KEY` are set
- Search and filters, plus the ability to save jobs
- Falls back to built-in sample listings if the live APIs are unreachable

### 3. Application tracker
- Add applications and update their status as you progress
- Delete applications you no longer need

### 4. Resume analyzer
- Built-in **ATS and skills analyzer** that works with no setup:
  - Detects resume sections and skills by category
  - Checks bullet points for measurable outcomes
  - Runs ATS-friendliness checks
  - Matches the resume against a pasted job description
  - Suggests freelance tips
- Optional AI upgrade using **Google Gemini** (or Groq) when an API key is configured
- Save analyses and retrieve them later

### 5. Accounts and profile
- Sign up and sign in with validated email and password
- One-click **demo account** for quick exploration
- Profile and settings pages

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, vanilla JavaScript, [Lucide](https://lucide.dev) icons |
| Backend | Node.js 18+, Express 4 |
| Database | Supabase (Postgres), optional; falls back to in-memory storage |
| Scheduling | `node-cron` |
| Email | `nodemailer` (Gmail SMTP) or Resend API |
| PDF and QR | `pdf-lib`, `qrcode` |
| AI (optional) | Google Gemini, Groq |
| Hosting | Vercel (static frontend plus serverless API) |

---

## Project Structure

```
CODE-COFFEE-main/
├── WorkSphere-Frontend/        # Browser UI
│   ├── index.html              # Main app (auth, dashboard, jobs, resume, settings)
│   ├── pay.html                # Public client payment page
│   ├── app.js                  # Main application logic
│   ├── api.js                  # API client wrapper
│   ├── auth-ui.js              # Sign-in / sign-up interface
│   ├── auth-validation.js      # Client-side form validation
│   ├── scroll-spy.js           # Sidebar highlighting while scrolling
│   └── styles.css              # All styling
│
├── WorkSphere-Backend/         # Express REST API
│   ├── src/
│   │   ├── server.js           # Routes, middleware, scheduler, static serving
│   │   ├── auth.js             # Validation, password hashing, session tokens
│   │   ├── db.js               # Data layer (Supabase or in-memory)
│   │   ├── nudges.js           # Reminder message generation
│   │   ├── email.js            # Email sending (Resend / SMTP / simulated)
│   │   ├── time.js             # Clock helper and invoice metrics
│   │   └── lib/
│   │       ├── interest.js         # Late-fee and interest calculations
│   │       └── resumeAnalyzer.js   # Built-in ATS and skills analyzer
│   └── api/index.js
│
├── api/index.js                # Vercel serverless entry (wraps the Express app)
├── supabase/schema.sql         # Database tables
├── vercel.json                 # Vercel routing and rewrites
├── package.json                # Root scripts and dependencies
└── .env.example                # Environment variable template
```

---

## Getting Started

### Prerequisites
- [Node.js](https://nodejs.org) 18 or newer
- npm

### Run locally

```bash
# 1. Install dependencies
npm install

# 2. (Optional) create your environment file
cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env

# 3. Start the server
npm start
```

Open **http://localhost:5000**. The same server serves both the frontend and the `/api/*` endpoints.

For auto-reload during development:

```bash
npm run dev
```

Check that the API is up at `http://localhost:5000/api/health`.

> The app works out of the box with **no keys at all**. Live jobs, the resume analyzer, and PayNudge drafts all run without any setup. Keys only unlock optional upgrades.

---

## Environment Variables

Copy `.env.example` to `.env` and fill in only what you need.

| Variable | Purpose | Required |
|---|---|---|
| `PORT` | Server port (default `5000`) | No |
| `FRONTEND_ORIGIN` | Allowed CORS origin | No |
| `SUPABASE_URL` | Supabase project URL for persistent storage | No |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service key | No |
| `AUTH_SESSION_SECRET` | Secret used to sign login sessions. **Set a strong value in production.** | Recommended |
| `GEMINI_API_KEY` | Enables Gemini-powered resume analysis | No |
| `GROQ_API_KEY` | Alternative AI provider | No |
| `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` | Adds Adzuna India job listings | No |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Gmail SMTP email (use an App Password) | No |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | Resend email delivery | No |
| `WORKSPHERE_UPI_ID` | Default UPI ID shown on payment links | No |

Never commit your real `.env` file. It is already listed in `.gitignore`.

---

## API Reference

All routes are prefixed with `/api`.

| Area | Method | Route | Purpose |
|---|---|---|---|
| Health | GET | `/health` | API status |
| Auth | POST | `/auth/signup` | Create an account |
| | POST | `/auth/signin` | Sign in |
| | POST | `/auth/demo` | Start a demo session |
| | POST | `/auth/signout` | Sign out |
| | GET | `/auth/me` | Current user |
| Profile | GET / PUT | `/profile` | Read or update profile |
| Jobs | GET | `/jobs` | Live and sample listings |
| | PATCH | `/jobs/:id` | Save or unsave a job |
| Applications | GET / POST | `/applications` | List or create |
| | PATCH / DELETE | `/applications/:id` | Update status or remove |
| Clients | GET / POST | `/clients` | List or add clients |
| | PATCH | `/clients/:id` | Update a client |
| Invoices | GET / POST | `/invoices` | List or create |
| | PATCH / DELETE | `/invoices/:id` | Update or delete |
| | GET | `/invoices/:id/details` | Full invoice details |
| | GET | `/invoices/:id/nudges` | Nudges for an invoice |
| | GET | `/invoices/:id/legal-notice.pdf` | Legal notice PDF |
| | POST | `/invoices/:id/reminder-draft` | Generate and send a reminder |
| Nudges | POST | `/nudges/run` | Run the scheduler manually |
| | POST | `/nudges/:id/rewrite` | Rewrite a nudge |
| | PATCH | `/nudges/:id` | Edit a nudge |
| Client payment | GET | `/pay/:token` | Public invoice data |
| | POST | `/pay/:token/promise` | Promise a payment date |
| | POST | `/pay/:token/paid` | Mark as paid |
| | POST | `/pay/:token/opt-out` | Stop reminders |
| Messages | POST | `/messages/send` | Send an email |
| Resume | POST | `/resume/analyze` | Analyze a resume |
| | POST | `/resume/enhance` | AI enhancement |
| | POST | `/resume/save` | Save an analysis |
| | GET | `/resume/saved` | Saved analyses |
| Notifications | GET | `/notifications` | List notifications |
| | PATCH | `/notifications/:id/read` | Mark one as read |
| | POST | `/notifications/read-all` | Mark all as read |
| Settings | GET / PATCH | `/app-settings` | App settings |
| Demo | POST | `/demo/reset` | Reset demo data |

---

## Database (Supabase)

Persistence is optional. Without Supabase credentials, data lives in memory and resets on restart.

To enable it:

1. Create a free project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** and run `supabase/schema.sql`.
3. Add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to your `.env`.

**Tables created:** `users`, `profiles`, `applications`, `saved_jobs`, `clients`, `invoices`, `nudges`, `payment_promises`, `invoice_events`, `notifications`, `app_settings`, `resume_analyses`.

---

## How PayNudge Works

```
Create invoice ──► Scheduler checks due dates every minute
                         │
        ┌────────────────┴─────────────────┐
        ▼                                  ▼
 Generate nudge in the right tone    Compute days overdue + late fee
        │                                  │
        └────────────────┬─────────────────┘
                         ▼
        Send email with a unique /pay/<token> link
                         │
                         ▼
   Client opens the payment page: pays via UPI, promises a date,
   marks as paid, or opts out. The freelancer confirms payment.
```

Each invoice gets a private public token, so clients can act on it without needing an account. Demo mode includes a **simulated clock** so you can fast-forward days and watch overdue states, late fees, and escalating nudges without waiting.

---

## Security Notes

- Passwords are hashed with **scrypt** and a per-user salt
- Login sessions are **signed tokens that expire after 24 hours**
- Sign-in, sign-up, and email endpoints are **rate limited**
- Inputs are validated on both the frontend and the backend
- CORS is restricted through `FRONTEND_ORIGIN`
- Always set a strong `AUTH_SESSION_SECRET` before deploying publicly

---

## Testing and Checks

Unit tests (Node's built-in test runner) cover authentication, interest calculations, the resume analyzer, form validation, and scroll-spy behavior:

```bash
node --test WorkSphere-Backend/src/auth.test.mjs
node --test WorkSphere-Backend/src/lib/interest.test.mjs
node --test WorkSphere-Backend/src/lib/resumeAnalyzer.test.mjs
node --test WorkSphere-Frontend/auth-validation.test.mjs
node --test WorkSphere-Frontend/scroll-spy.test.mjs
```

Syntax check for all source files:

```bash
npm run lint
```

---

## Deployment (Vercel)

1. Push the project to GitHub.
2. Import the repository in [Vercel](https://vercel.com) with **Root Directory** set to `./`.
3. Add the environment variables you need under **Project Settings → Environment Variables**.
4. Deploy.

`vercel.json` already serves `WorkSphere-Frontend/` as the static site and routes `/api/*` to the serverless function in `api/index.js`. It also maps `/pay/*` to the payment page and the sign-in routes to the main app.

> Use Supabase when deploying. Serverless functions restart often, which would wipe in-memory data.

---

## Limitations

- Without Supabase, all data is **in-memory** and resets on restart or cold start
- Payments are completed through the client's own UPI app. There is no built-in payment gateway, so the freelancer confirms receipt manually
- Live job listings depend on the uptime of the third-party public APIs
- The built-in resume analyzer is rule-based. Its scores are guidance, not a guarantee of how any real ATS will rank a resume
- Email runs in simulated mode until Resend or SMTP credentials are configured

---

## Author

Built by **Himanshu Jain**. Connect on [LinkedIn](https://www.linkedin.com/in/himanshu-jain-0738a4391).
