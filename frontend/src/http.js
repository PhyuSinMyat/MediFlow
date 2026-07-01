// Relative paths — Vite's dev server proxies /api and /webhook to the backend
// (see vite.config.js). This works whether the page is loaded from localhost
// or through a tunnel (ngrok/localtunnel), since the proxy runs on the same
// machine as the backend regardless of which host reached the dev server.
const BASE = import.meta.env.VITE_API_BASE_URL || "";

async function get(path) {
  const res = await fetch(`${BASE}${path}`);
  return res.json();
}

async function post(path, body = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify(body),
  });
  return res.json();
}

async function put(path, body = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method:  "PUT",
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify(body),
  });
  return res.json();
}

async function del(path) {
  const res = await fetch(`${BASE}${path}`, { method: "DELETE" });
  return res.json();
}

export default { get, post, put, del };
