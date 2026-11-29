# WorkSphere

Full-stack career and freelancer workspace (static frontend + Express REST API), configured for both local development and single-project Vercel deployment.

## Integrated Free APIs
- **Live Jobs (Zero API Key Needed)**:
  - [Jobicy Public Jobs API](https://jobicy.com/api/jobs)
  - [Remotive Remote Jobs API](https://remotive.com/api/remote-jobs)
  - [Arbeitnow Job Board API](https://www.arbeitnow.com/api/job-board-api)
  - Optional: **Adzuna India Jobs API** via `ADZUNA_APP_ID` + `ADZUNA_APP_KEY`
- **Resume Analyzer**:
  - Works out-of-the-box with the built-in ATS & skills analyzer (`POST /api/resume/analyze`)
  - Optional: upgrades to **Google Gemini API** (`gemini-2.5-flash`) when `GEMINI_API_KEY` is configured
- **PayNudge**:
  - Generates client reminder drafts + **UPI deep links** (`upi://pay?...`)
  - Optional: sends real emails via **Resend API** when `RESEND_API_KEY` is configured

## Project Structure
- `WorkSphere-Frontend/` — Frontend UI (`index.html`, `styles.css`, `app.js`, `api.js`)
- `WorkSphere-Backend/` — Express REST API (`src/server.js`)
- `api/index.js` — Vercel Serverless Function entrypoint wrapping the Express app
- `vercel.json` — Vercel static output + `/api/*` rewrite config
- `package.json` — Root dependencies & scripts for Vercel and local start

## Run Locally
```bash
npm install
npm start
```
Open `http://localhost:5000` (serves both the frontend and `/api/*` endpoints).

## Deploy to Vercel
1. Push changes to GitHub (`git push`).
2. Import the repository in Vercel with **Root Directory** set to `./`.
3. Optionally add environment variables (`GEMINI_API_KEY`, `ADZUNA_APP_ID`, `ADZUNA_APP_KEY`, `RESEND_API_KEY`, `WORKSPHERE_UPI_ID`) in Vercel Project Settings.

> **Note:** Applications, invoices, and profile changes are stored in memory on the backend for prototype/demo purposes, so serverless cold starts or server restarts reset changes to defaults.
