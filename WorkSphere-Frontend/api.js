// WorkSphere frontend API client.
// 1. Same-origin /api by default (when deployed from repo root or local Express).
// 2. If frontend & backend are deployed as separate Vercel projects, either:
//    - set DEFAULT_REMOTE_API_URL below to your backend Vercel URL (e.g. "https://worksphere-api.vercel.app"), OR
//    - open your frontend URL once with ?api=https://your-backend.vercel.app
const DEFAULT_REMOTE_API_URL = "";

function resolveInitialApiUrl() {
  if (window.WORKSPHERE_API_URL) return window.WORKSPHERE_API_URL.replace(/\/+$/, "");
  try {
    const params = new URLSearchParams(window.location.search);
    const paramApi = params.get("api");
    if (paramApi === "reset") {
      localStorage.removeItem("worksphere_api_url");
    } else if (paramApi && /^https?:\/\//i.test(paramApi)) {
      const clean = paramApi.replace(/\/+$/, "");
      localStorage.setItem("worksphere_api_url", clean);
      return clean;
    }
    const saved = localStorage.getItem("worksphere_api_url");
    if (saved) return saved.replace(/\/+$/, "");
  } catch {
    // ignore storage errors
  }
  if (DEFAULT_REMOTE_API_URL) return DEFAULT_REMOTE_API_URL.replace(/\/+$/, "");
  return window.location.protocol === "file:" ? "http://localhost:5000" : "";
}

let API_BASE_URL = resolveInitialApiUrl();

async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) }
  });
  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || `API request failed: ${response.status}`);
  }
  return response.status === 204 ? null : response.json();
}

async function checkBackend() {
  try {
    await apiRequest("/api/health");
    document.documentElement.dataset.backend = "connected";
    return true;
  } catch {
    const isLocalStatic =
      !window.WORKSPHERE_API_URL &&
      API_BASE_URL === "" &&
      (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") &&
      window.location.port !== "5000";
    if (isLocalStatic) {
      API_BASE_URL = "http://localhost:5000";
      try {
        await apiRequest("/api/health");
        document.documentElement.dataset.backend = "connected";
        return true;
      } catch {
        // fall through to offline
      }
    }
    document.documentElement.dataset.backend = "offline";
    return false;
  }
}
