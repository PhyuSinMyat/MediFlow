// Relative paths — Vite's dev server proxies /api and /webhook to the backend
// (see vite.config.js). This works whether the page is loaded from localhost
// or through a tunnel (ngrok/localtunnel), since the proxy runs on the same
// machine as the backend regardless of which host reached the dev server.
const BASE = import.meta.env.VITE_API_BASE_URL || "";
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

async function get(path) {
  const res = await fetch(`${BASE}${path}`, { headers: authHeaders() });
  handleUnauthorized(res);
  return res.json();
}

async function post(path, body = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method:  "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body:    JSON.stringify(body),
  });
  handleUnauthorized(res);
  return res.json();
}

async function put(path, body = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method:  "PUT",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body:    JSON.stringify(body),
  });
  handleUnauthorized(res);
  return res.json();
}

async function del(path) {
  const res = await fetch(`${BASE}${path}`, { method: "DELETE", headers: authHeaders() });
  handleUnauthorized(res);
  return res.json();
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
