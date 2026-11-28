// WorkSphere frontend API client.
// 1. Same-origin /api by default (when deployed from repo root or local Express).
// 2. If frontend & backend are deployed as separate Vercel projects, either:
//    - set DEFAULT_REMOTE_API_URL below to your backend Vercel URL (e.g. "https://worksphere-api.vercel.app"), OR
//    - open your frontend URL once with ?api=https://your-backend.vercel.app
const DEFAULT_REMOTE_API_URL = "";

let HAS_EXPLICIT_API_OVERRIDE = false;

function resolveInitialApiUrl() {
  if (window.WORKSPHERE_API_URL) {
    HAS_EXPLICIT_API_OVERRIDE = true;
    return window.WORKSPHERE_API_URL.replace(/\/+$/, "");
  }
  try {
    const params = new URLSearchParams(window.location.search);
    const paramApi = params.get("api");
    if (paramApi === "reset") {
      localStorage.removeItem("worksphere_api_url");
    } else if (paramApi && /^https?:\/\//i.test(paramApi)) {
      const clean = paramApi.replace(/\/+$/, "");
      localStorage.setItem("worksphere_api_url", clean);
      HAS_EXPLICIT_API_OVERRIDE = true;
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
const AUTH_STORAGE_KEY = "worksphere_auth_token";
let IN_MEMORY_AUTH_TOKEN = (() => {
  try {
    return sessionStorage.getItem(AUTH_STORAGE_KEY) || "";
  } catch {
    return "";
  }
})();

function setAuthToken(token) {
  IN_MEMORY_AUTH_TOKEN = typeof token === "string" ? token.trim() : "";
  try {
    if (IN_MEMORY_AUTH_TOKEN) sessionStorage.setItem(AUTH_STORAGE_KEY, IN_MEMORY_AUTH_TOKEN);
    else sessionStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

function getAuthToken() {
  return IN_MEMORY_AUTH_TOKEN;
}

function clearAuthToken() {
  IN_MEMORY_AUTH_TOKEN = "";
  try {
    sessionStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

async function apiRequest(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (IN_MEMORY_AUTH_TOKEN && !headers.Authorization) {
    headers.Authorization = `Bearer ${IN_MEMORY_AUTH_TOKEN}`;
  }
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      cache: "no-store",
      ...options,
      headers
    });
  } catch {
    const netErr = new Error("Server unavailable. Please check your connection and try again.");
    netErr.status = 0;
    netErr.code = "SERVER_UNAVAILABLE";
    netErr.fieldErrors = {};
    throw netErr;
  }
  if (!response.ok) {
    const rawText = await response.text();
    let parsed = null;
    try {
      parsed = rawText ? JSON.parse(rawText) : null;
    } catch {
      parsed = null;
    }
    const err = new Error(parsed?.error || rawText || `API request failed: ${response.status}`);
    err.status = response.status;
    err.code = parsed?.code || "";
    err.fieldErrors = parsed?.fieldErrors || {};
    throw err;
  }
  return response.status === 204 ? null : response.json();
}

async function checkBackend() {
  // If localStorage held an old external ?api= URL from a previous session, prefer working same-origin /api.
  if (!HAS_EXPLICIT_API_OVERRIDE && API_BASE_URL && window.location.protocol !== "file:") {
    const prevBase = API_BASE_URL;
    API_BASE_URL = "";
    try {
      await apiRequest("/api/health");
      try {
        localStorage.removeItem("worksphere_api_url");
      } catch {
        // ignore storage errors
      }
      document.documentElement.dataset.backend = "connected";
      return true;
    } catch {
      API_BASE_URL = prevBase;
    }
  }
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
