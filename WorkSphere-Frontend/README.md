# WorkSphere Frontend

This folder contains the WorkSphere browser UI.

## Run
1. Start the backend first (see the Backend folder README).
2. Open `index.html` in Chrome/Edge. For a smoother local development setup, use VS Code Live Server.
3. The top bar shows `API connected` when the backend is reachable, otherwise the interface stays in `Demo mode`.

Default backend URL: `http://localhost:5000`.

To use a deployed backend, edit `API_BASE_URL` in `api.js`.

## Included
- Responsive dashboard and sidebar navigation
- Opportunity search and filters
- Saved opportunities
- Application tracker
- PayNudge invoice creation and reminder draft UI
- Resume upload preview
- Profile and settings screens

## Notes
The frontend uses sample/demo opportunities initially. When the backend is online, it loads job and application data from the API. The current backend stores data in memory, so restarting the backend resets records. No real job platform, AI model, email, WhatsApp or payment gateway is connected yet.
