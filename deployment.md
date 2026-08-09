# Deployment

## Cloud Services

| Layer | Service | Public URL |
|-------|---------|------------|
| Frontend | Render (static site) | https://efar-frontend.onrender.com |
| Backend | Render (web service) | https://efar-backend-latest.onrender.com |
| Database | MongoDB Atlas | *(connection string only — no public URL)* |
| File Storage | *(not implemented)* | See `design/architecture.md`'s "Known gap" note — leave-request MC uploads are not persisted anywhere yet |

> This replaces an earlier version of this doc that referenced Neon
> (PostgreSQL) and Cloudinary — neither was ever implemented. The actual
> database is MongoDB Atlas (see `backend/src/db.js`). It also replaces an
> even earlier Vercel-for-frontend setup — both frontend and backend now
> deploy from a single Render Blueprint (`render.yaml` at the repo root),
> so there's only one dashboard to manage.

---

## One-time setup: MongoDB Atlas

1. Create a free account at [mongodb.com/cloud/atlas/register](https://www.mongodb.com/cloud/atlas/register).
2. Create a free **M0** cluster.
3. Under **Database Access**, create a database user + password.
4. Under **Network Access**, add `0.0.0.0/0` (allow from anywhere) — fine for a class project.
5. Click **Connect → Drivers**, copy the connection string, and add `/efar` as the database name before the `?`:
   ```
   mongodb+srv://<user>:<password>@<cluster>.mongodb.net/efar?...
   ```
   This becomes `MONGODB_URI` below.

---

## Deploying both frontend and backend (Render Blueprint)

A `render.yaml` Blueprint at the repo root defines both services — Render
reads it automatically when you connect the repo as a Blueprint.

1. Push this repo to GitHub/GitLab (already done — see the repo's own remotes).
2. In the [Render dashboard](https://dashboard.render.com), click **New → Blueprint** and connect the repo. Render auto-detects `render.yaml` at the root and shows two services to create: `efar-backend` (web service) and `efar-frontend` (static site).
3. Click **Apply** — Render provisions both. `efar-backend` runs `npm install` then `npm start` on the `PORT` it assigns automatically. `efar-frontend` runs `npm install && npm run build` and serves the `dist` folder, with a SPA rewrite (`/*` → `/index.html`) already configured.
4. Both services declare their secrets as required-but-unset, so Render will prompt for them (or set them afterward under each service's **Environment** tab):

   **`efar-backend`:**

   | Variable | Value |
   |----------|-------|
   | `MONGODB_URI` | From the Atlas setup above |
   | `JWT_SECRET` | Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
   | `VERIFY_TOKEN` | Any string you'll also enter in Meta's webhook setup |
   | `ACCESS_TOKEN` | Meta WhatsApp Business API access token |
   | `PHONE_NUMBER_ID` | From Meta Developer Console |
   | `DIRECTOR_PHONE` | WhatsApp number to alert on emergencies/no-shows |
   | `AVAILABILITY_FLOW_ID` | WhatsApp Flow ID for the part-time "Set Availability" calendar picker (see below) |
   | `FLOW_PRIVATE_KEY` | RSA private key for the Flow above — generate with `node scripts/generate-flow-keys.js` (see below) |
   | `FLOW_PRIVATE_KEY_PASSPHRASE` | Only needed if that key was generated with a passphrase |
   | `CLIENT_URL` | The `efar-frontend` URL once it's deployed (step 5) — comma-separate if you add more origins |

   **`efar-frontend`:**

   | Variable | Value |
   |----------|-------|
   | `VITE_API_BASE_URL` | The `efar-backend` URL, e.g. `https://efar-backend.onrender.com` |

5. This is chicken-and-egg on the first deploy — each service's URL isn't known until it's deployed once. Deploy `efar-backend` first, copy its URL into `efar-frontend`'s `VITE_API_BASE_URL`, deploy `efar-frontend`, then copy *that* URL into `efar-backend`'s `CLIENT_URL` and trigger a manual redeploy of the backend (env var changes don't auto-redeploy a web service). `VITE_API_BASE_URL` is baked in at build time, so any later change to it also needs a redeploy (not just a restart) of `efar-frontend`.
6. Update the table above and `design/architecture.md` with both final URLs.
7. Point Meta's WhatsApp webhook at `https://efar-backend.onrender.com/webhook` with the same `VERIFY_TOKEN`.

---

## One-time setup: "Set Availability" WhatsApp Flow (calendar picker)

Part-time staff can set their availability either by typing day names in
plain WhatsApp text (works out of the box, no setup needed), or — once this
is configured — by tapping dates on an actual calendar. Both use the same
`submitAvailability()` under the hood, so nothing else changes based on
which one is active.

1. From `backend/`, run:
   ```bash
   node scripts/generate-flow-keys.js
   ```
   This generates an RSA keypair, prints a `FLOW_PRIVATE_KEY` value to add to
   `backend/.env`, and — if `ACCESS_TOKEN`/`PHONE_NUMBER_ID` are already set —
   uploads the public half to Meta for you.
2. In Meta Developer Console → your app → **WhatsApp → Flows** → **Create Flow**.
3. Use the Flow Builder's JSON editor to paste in `backend/src/data/availabilityFlow.json`. The builder validates it live — if a component property name has drifted from what's in this repo, fix it here; Meta's validator is the source of truth, not this doc.
4. Set the Flow's **Endpoint URI** to `https://<your-backend-domain>/webhook/flows` (same domain as the regular webhook, e.g. your ngrok URL locally, or the Render backend URL in production).
5. **Publish** the Flow, then copy its **Flow ID** into `AVAILABILITY_FLOW_ID` in `backend/.env` (or the Render dashboard).
6. Restart the backend. Part-timers who type *availability* (or get the automated weekly nudge) now get the calendar picker instead of the text prompt.

Leaving `AVAILABILITY_FLOW_ID` unset skips all of this — the bot just keeps using the text-based check-in, so there's no hard dependency on completing this setup.

---

## Environment Variables Reference

### Frontend (`frontend/.env`)

Copy `frontend/.env.example` → `frontend/.env` and fill in real values.

| Variable | Description | Example |
|----------|-------------|---------|
| `VITE_API_BASE_URL` | Base URL of the deployed backend. Leave empty for local dev — Vite's dev-server proxy (`frontend/vite.config.js`) forwards `/api` and `/webhook` to `localhost:3001` automatically. | `https://efar-backend.onrender.com` |

### Backend (`backend/.env`)

Copy `backend/.env.example` → `backend/.env` and fill in real values.

| Variable | Description | Example |
|----------|-------------|---------|
| `PORT` | Port the server listens on (Render sets this automatically in production) | `3001` |
| `VERIFY_TOKEN` | Token for Meta webhook verification | `EFAR_WEBHOOK_2025` |
| `ACCESS_TOKEN` | Meta WhatsApp Business API access token | *(from Meta Developer Console)* |
| `PHONE_NUMBER_ID` | Phone number ID from Meta Developer Console | *(numeric string)* |
| `DIRECTOR_PHONE` | WhatsApp number that receives emergency/no-show alerts | `6512345678` |
| `AVAILABILITY_FLOW_ID` | Published WhatsApp Flow ID for the part-time "Set Availability" calendar picker — see `backend/src/data/availabilityFlow.json`. Leave unset to disable the *availability* bot command. | *(from Meta Developer Console → WhatsApp → Flows)* |
| `CLIENT_URL` | Allowed frontend origin(s) for CORS — comma-separate for multiple | `http://localhost:5173,https://efar-frontend.onrender.com` |
| `MONGODB_URI` | MongoDB Atlas connection string | `mongodb+srv://user:pass@cluster.mongodb.net/efar` |
| `JWT_SECRET` | Secret key for signing login JWTs | *(random 32+ byte hex string)* |
| `AVAILABILITY_FLOW_MODE` | Optional — set to `draft` while testing an unpublished Flow in Meta's Flow Builder; leave unset (defaults to published/live behavior) once the Flow is published | `draft` |
| `FLOW_PRIVATE_KEY` | RSA private key (PKCS8 PEM) matching the public key uploaded to Meta for the Flow above — see `scripts/generate-flow-keys.js` | *(from Meta Developer Console → WhatsApp → Flows)* |
| `FLOW_PRIVATE_KEY_PASSPHRASE` | Only needed if that key was generated with a passphrase | *(from Meta Developer Console → WhatsApp → Flows)* |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary account identifier, used to store uploaded MC (medical certificate) photos. Leave unset to skip real storage (falls back to a placeholder string) | *(from cloudinary.com dashboard)* |
| `CLOUDINARY_API_KEY` | Cloudinary API key | *(from cloudinary.com dashboard)* |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret | *(from cloudinary.com dashboard)* |
| `OPENROUTER_API_KEY` | Powers the Auto-Scheduler's "Ask AI" feature and the MC upload sanity-check. Leave unset to skip both | *(from openrouter.ai dashboard)* |
| `MC_VERIFICATION_MODEL` | Vision-capable OpenRouter model used to sanity-check MC photo uploads | `nvidia/nemotron-nano-12b-v2-vl:free` |

> **Never commit actual secret values.** `backend/.env` and `frontend/.env` are
> both gitignored — only the `.env.example` templates are committed.
