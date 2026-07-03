# Deployment

## Cloud Services

| Layer | Service | Public URL |
|-------|---------|------------|
| Frontend | Vercel | *(update once deployed — see steps below)* |
| Backend | Render | *(update once deployed — see steps below)* |
| Database | MongoDB Atlas | *(connection string only — no public URL)* |
| File Storage | *(not implemented)* | See `design/architecture.md`'s "Known gap" note — leave-request MC uploads are not persisted anywhere yet |

> This replaces an earlier version of this doc that referenced Neon
> (PostgreSQL) and Cloudinary — neither was ever implemented. The actual
> database is MongoDB Atlas (see `backend/src/db.js`).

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

## Deploying the backend (Render)

A `backend/render.yaml` Blueprint is included — Render can read it directly.

1. Push this repo to GitHub/GitLab (already done — see the repo's own remotes).
2. In the [Render dashboard](https://dashboard.render.com), click **New → Blueprint**, connect the repo, and point it at `backend/render.yaml`.
3. Render will provision a Web Service named `efar-backend` running `npm install && npm start` on port `3001` (via `PORT` env var, which Render sets automatically).
4. Set the following environment variables in Render's dashboard (they're declared as required-but-unset in `render.yaml`, so Render will prompt for them):

   | Variable | Value |
   |----------|-------|
   | `MONGODB_URI` | From the Atlas setup above |
   | `JWT_SECRET` | Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
   | `VERIFY_TOKEN` | Any string you'll also enter in Meta's webhook setup |
   | `ACCESS_TOKEN` | Meta WhatsApp Business API access token |
   | `PHONE_NUMBER_ID` | From Meta Developer Console |
   | `DIRECTOR_PHONE` | WhatsApp number to alert on emergencies/no-shows |
   | `CLIENT_URL` | Your Vercel frontend URL, once you have it (comma-separate multiple origins) |

5. Deploy. Render gives you a URL like `https://efar-backend.onrender.com` — update the table above and `design/architecture.md`.
6. Point Meta's WhatsApp webhook at `https://efar-backend.onrender.com/webhook` with the same `VERIFY_TOKEN`.

---

## Deploying the frontend (Vercel)

A `frontend/vercel.json` is included specifying the Vite build.

1. In the [Vercel dashboard](https://vercel.com/new), import this repo, set the **Root Directory** to `frontend`.
2. Vercel auto-detects the Vite framework preset from `vercel.json`.
3. Add one environment variable:

   | Variable | Value |
   |----------|-------|
   | `VITE_API_BASE_URL` | Your Render backend URL, e.g. `https://efar-backend.onrender.com` |

4. Deploy. Vercel gives you a URL like `https://efar.vercel.app` — update the table above, then go back to Render and set `CLIENT_URL` to that same URL so CORS allows it.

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
| `DIRECTOR_PHONE` | WhatsApp number that receives emergency/no-show alerts | `6588094195` |
| `CLIENT_URL` | Allowed frontend origin(s) for CORS — comma-separate for multiple | `http://localhost:5173,https://efar.vercel.app` |
| `MONGODB_URI` | MongoDB Atlas connection string | `mongodb+srv://user:pass@cluster.mongodb.net/efar` |
| `JWT_SECRET` | Secret key for signing login JWTs | *(random 32+ byte hex string)* |

> **Never commit actual secret values.** `backend/.env` and `frontend/.env` are
> both gitignored — only the `.env.example` templates are committed.
