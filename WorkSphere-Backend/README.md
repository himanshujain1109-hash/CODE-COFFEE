# WorkSphere Backend API

Express.js REST API starter for the WorkSphere frontend.

## Requirements
- Node.js 18+ (LTS recommended)
- npm

## Start locally
```bash
cd WorkSphere-Backend
npm install
cp .env.example .env
npm run dev
```
On Windows PowerShell, if `cp` does not work:
```powershell
Copy-Item .env.example .env
```
API runs at `http://localhost:5000`.

Test health:
- Open `http://localhost:5000/api/health`
- Expected response: `{ "ok": true, "service": "WorkSphere API" }`

## API routes
| Method | Route | Purpose |
|---|---|---|
| GET | `/api/health` | API health check |
| GET | `/api/jobs` | Demo opportunity listings |
| GET/POST | `/api/applications` | Read/create applications |
| PATCH | `/api/applications/:id` | Update application status |
| GET/POST | `/api/invoices` | Read/create invoices |
| POST | `/api/invoices/:id/reminder-draft` | Create a reminder draft (does not send it) |
| GET/PUT | `/api/profile` | Read/update demo profile |

## Important limitations
- Data is stored in JavaScript arrays/in-memory variables. Restarting the server resets changes.
- No authentication, database, production security, real job-platform APIs, AI provider, email/WhatsApp sender, or payment gateway is configured.
- The jobs are sample data. Do not represent them as live jobs.
- Before public deployment, add authentication, input validation, rate limiting, secure secrets, database persistence, and provider/API terms compliance.

## Frontend connection
The frontend calls `http://localhost:5000` by default. If hosting the backend elsewhere, update `API_BASE_URL` in the frontend `api.js`.
