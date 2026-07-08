# System Architecture

## Folder Structure

### Frontend (`frontend/src/`)

```
frontend/src/
├── App.jsx       — Root component; houses all pages and shells (login,
│                   Operations Director dashboard, Paramedic/Driver portal)
├── http.js       — Centralised API fetch helper: attaches the stored JWT as
│                   an Authorization header on every request, and broadcasts
│                   a global "auth:unauthorized" event on any 401 so the app
│                   can drop back to the login screen
├── main.jsx      — React entry point (ReactDOM.createRoot)
└── index.css     — Global reset and base styles
```

> The current implementation uses a single-file architecture, intentional
> for a rapid prototype. A production split would separate pages,
> components, hooks, and utilities into sub-folders.

### Backend (`backend/src/`)

```
backend/src/
├── index.js            — Express server: REST routes, Socket.IO setup,
│                         WhatsApp webhook handler, leave-request bot logic,
│                         weekly schedule release, shift reminder scan
├── db.js               — MongoDB connection (Mongoose)
├── migrate.js           — One-off script: loads the old data.json (from
│                         before the MongoDB migration) into the database
├── middleware/
│   └── auth.js          — JWT signing + requireAuth middleware
└── models/
    ├── User.js           — Login credentials (bcrypt-hashed)
    ├── Staff.js          — Operational staff directory
    ├── Shift.js          — Individual scheduled shifts
    ├── LeaveRequest.js    — Leave applications
    ├── EmergencyBroadcast.js — Urgent shift-coverage broadcasts
    ├── Session.js         — Current in-progress WhatsApp bot conversation
    ├── SessionHistory.js  — Permanent archive of past bot sessions
    └── Meta.js            — Generic single-value settings store
```

> `index.js` remains a single large file for the route handlers themselves —
> a production split would separate `routes/`, and pull the bot-conversation
> logic (`STEPS`, `handleMessage`) into its own module.

## Third-Party Services

| Service | Purpose |
|---------|---------|
| Meta WhatsApp Business API | Inbound and outbound WhatsApp messages for the leave-request bot, weekly schedule delivery, and emergency broadcasts |
| ngrok | Exposes the local Express server as a public HTTPS endpoint for Meta webhook verification during development |
| Socket.IO | Real-time push from backend to the Director's dashboard — an `emergency:updated` event fires on every broadcast/response change so the Emergency Replacement list updates live without polling |
| MongoDB Atlas | Cloud-hosted database (see Data Layer below) |

## Generative AI Services

None integrated into the running application. AI (Claude Code) was used
during development — see `Bhargavi Venkatesh/ai-logs/` for session logs and
`ai-reflection.md` for the accompanying reflection.

## Data Layer

MongoDB (Atlas, cloud-hosted), accessed via Mongoose. See
`Bhargavi Venkatesh/database-schema.md` for the full collection reference
and `er-diagram.md` for the relationship diagram. An earlier version of this
document specified Neon (serverless Postgres) — that was never implemented;
the actual, running database is MongoDB.

**Known gap:** leave requests reference an `mcDocument` field, but there is
no file-storage integration (e.g. Cloudinary/S3) — the WhatsApp bot records
only a placeholder string (`"[Document uploaded]"` or `"N/A"`), not an actual
file URL. A real implementation would need to download the media from Meta's
Graph API and upload it to object storage.

## Authentication & Authorization

JWT-based, implemented in `backend/src/middleware/auth.js`:
- `POST /api/auth/login` verifies email + bcrypt-hashed password, issues an
  8-hour JWT carrying `{ sub, email, name, portal, role, staffId }`.
- Every other `/api/*` and `/debug/*` route is behind `requireAuth`
  middleware — no token, no access (`401`). `GET /webhook`, `POST /webhook`,
  `GET /healthz`, and `GET /` are the only routes reachable without a token
  (the WhatsApp webhook must be publicly reachable by Meta; `/healthz` is a
  monitoring endpoint).
- The frontend stores the token in `localStorage`, attaches it to every API
  call via `http.js`, and restores a session on page load by calling
  `GET /api/auth/me`. Any `401` response anywhere in the app force-logs-out
  back to the login screen.

## Cloud Deployment

| Layer | Service | Notes |
|-------|---------|-------|
| Frontend | Render (static site) | Hosts the static React build |
| Backend | Render (web service) | Runs the Node/Express + Socket.IO server |
| Database | MongoDB Atlas | Free-tier cluster |
| File Storage | *(not implemented — see Known Gap above)* | |

See [`../deployment.md`](../deployment.md) for the exact setup steps, public
URLs (once live), and required environment variables.

## Architecture Diagram

See [`architecture-diagram.md`](architecture-diagram.md) for the full system diagram (Mermaid source + PNG).
