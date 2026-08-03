// Relative paths — Vite's dev server proxies /api and /webhook to the backend
// (see vite.config.js). This works whether the page is loaded from localhost
// or through a tunnel (ngrok/localtunnel), since the proxy runs on the same
// machine as the backend regardless of which host reached the dev server.
export const BASE = import.meta.env.VITE_API_BASE_URL || "";
const TOKEN_KEY = "efar_token";

function authHeaders(extra = {}) {
  const token = localStorage.getItem(TOKEN_KEY);
  return token ? { ...extra, Authorization: `Bearer ${token}` } : extra;
}

// A 401 means the token is missing/expired — broadcast it so the app can drop
// back to the login screen instead of leaving a broken dashboard on screen.
function handleUnauthorized(res) {
  if (res.status === 401) window.dispatchEvent(new CustomEvent("auth:unauthorized"));
  return res;
}

// Response bodies aren't guaranteed to be JSON (e.g. a 405 from a
// misconfigured/misrouted host arrives with an empty body) — parse
// defensively instead of letting res.json() throw on empty/non-JSON content
// and crash callers as an unhandled rejection.
async function parseResponse(res) {
  handleUnauthorized(res);
  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    return { error: (data && data.error) || `Request failed (${res.status})` };
  }
  // A 2xx with an empty/non-JSON body (e.g. an intermediary returning a bare
  // 200) must never surface as null — every caller assumes it can safely
  // read a property off the result right after checking res?.error.
  return data ?? {};
}

async function get(path) {
  const res = await fetch(`${BASE}${path}`, { headers: authHeaders() });
  return parseResponse(res);
}

async function post(path, body = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method:  "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body:    JSON.stringify(body),
  });
  return parseResponse(res);
}

async function put(path, body = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method:  "PUT",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body:    JSON.stringify(body),
  });
  return parseResponse(res);
}

async function del(path) {
  const res = await fetch(`${BASE}${path}`, { method: "DELETE", headers: authHeaders() });
  return parseResponse(res);
}

function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}
function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}
function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export default { get, post, put, del, setToken, clearToken, getToken };
