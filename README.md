# WorkSphere

Full-stack career and freelancer workspace (static frontend + Express REST API), configured for both local development and single-project Vercel deployment.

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
1. Push this folder to GitHub (or deploy directly with Vercel CLI: `npx vercel`).
2. Keep the **Root Directory** as `./` (project root).
3. Vercel automatically serves `WorkSphere-Frontend` as static files and routes `/api/*` to `api/index.js`.

> **Note:** Data is stored in memory on the backend for prototype/demo purposes, so serverless cold starts or server restarts reset changes to the default sample records.
