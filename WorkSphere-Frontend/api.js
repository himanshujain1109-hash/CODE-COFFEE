// WorkSphere frontend API client.
// Uses same-origin /api by default (Vercel & Express local server),
// and falls back to http://localhost:5000 when opened via file:// or Live Server.
let API_BASE_URL = window.WORKSPHERE_API_URL ?? (window.location.protocol === "file:" ? "http://localhost:5000" : "");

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
