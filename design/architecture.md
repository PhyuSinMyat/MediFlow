# System Architecture

## Folder Structure

### Frontend (`frontend/src/`)

```
frontend/src/
├── App.jsx                 — Root component: login screen, routing between the
│                             Operations Director dashboard (DashboardShell) and
│                             the Paramedic/Driver portal (ParamedicShell), and the
│                             Director's Monthly Schedule tab (DirectorMonthlyTab)
├── http.js                 — Centralised API fetch helper: attaches the stored
│                             JWT as an Authorization header on every request, and
│                             broadcasts a global "auth:unauthorized" event on any
│                             401 so the app can drop back to the login screen
├── theme.js                — Shared MUI theme
├── toast.js                — Shared toast/snackbar helper
├── main.jsx                — React entry point (ReactDOM.createRoot)
├── index.css                — Global reset and base styles
├── ConflictCenter/          — Conflict Intelligence Center: table, KPI row, trend
│                             chart, timeline, per-conflict drawer, Smart
│                             Recommendations, Root Cause/Operational Impact panels,
│                             Recurring Risk panel, Resolution Precedent/Simulator,
│                             "Log a Conflict" and "Resolve All" dialogs
├── MonthlySchedule/         — Pre-publish Constraint Validation Engine dialog
│                             (the grid itself lives in App.jsx's DirectorMonthlyTab)
├── LeaveManagement/         — Director's Leave & Emergency tab: request table,
│                             Leave Decision Support (coverage comparison, risk
│                             assessment, replacement suggestions, workflow
│                             timeline), low-balance alerts, emergency replacement
├── LeaveTypeManagement/     — Leave type catalog admin (create/edit/disable/
│                             delete, KPIs, activity log)
├── AvailabilityManagement/  — Director's review queue for part-time staff
│                             availability submissions
├── DecisionHistory/         — Enterprise Decision Log viewer (filters, timeline)
├── GlobalSearch/            — Cross-module staff/leave/conflict/roster search
├── StaffDashboard/          — Paramedic/Driver portal's own Dashboard tab
└── StaffLeave/              — Paramedic/Driver portal's own Apply-for-Leave tab
```

> `App.jsx` still holds the login screen, both portal shells, and the
> Director's Monthly Schedule grid directly — an earlier "single-file"
> description of this codebase is now stale everywhere else: every other
> major feature area (Conflict Detection, Leave Management, Leave Types,
> Availability, Decision History, Search) has since been split into its own
> folder under `frontend/src/`, each with its own components and hooks.

### Backend (`backend/src/`)

```
backend/src/
├── index.js                — Express bootstrap: CORS, Socket.IO attach, error
│                             handlers, DB connect + seed, background jobs start
├── db.js                    — MongoDB connection (Mongoose)
├── migrate.js               — One-off script: loads the pre-MongoDB data.json
│                             into the database
├── config/
│   └── env.js                — Centralised env var loading (PORT, JWT_SECRET,
│                             WhatsApp tokens, Mongo URI, etc.)
├── routes/                  — One file per resource (authRoutes, staffRoutes,
│                             leaveRoutes, leaveTypeRoutes, shiftRoutes,
│                             availabilityRoutes, emergencyRoutes, rotaRoutes,
│                             conflictRoutes, dashboardRoutes, decisionRoutes,
│                             searchRoutes, scheduleRoutes, sessionRoutes,
│                             debugRoutes, healthRoutes, webhookRoutes),
│                             mounted together in routes/index.js
├── controllers/             — HTTP layer per resource, mirroring routes/ 1:1
│                             (authController, staffController, leaveController,
│                             leaveTypeController, shiftController,
│                             availabilityController, emergencyController,
│                             rotaController, conflictController,
│                             dashboardController, decisionController,
│                             searchController, scheduleController,
│                             debugController, healthController,
│                             webhookController)
├── middleware/
│   ├── auth.js               — JWT signing + requireAuth middleware
│   ├── authorize.js          — requireRole(...portals) — role-based access
│   │                          control on top of requireAuth
│   └── validate.js           — Dependency-free request-body validation
│                             (validateBody({ field: { required, type, enum,
│                             minLength, pattern } }))
├── services/                 — Business logic, one concern per file:
│   │                          botService/whatsappService (WhatsApp bot +
│   │                          outbound messaging), scheduleService (weekly
│   │                          Shift release + Shift-based conflict scan),
│   │                          emergencyService (broadcast lifecycle),
│   │                          rotaService/rosterShiftFacts/rosterValidationService
│   │                          (Monthly Schedule generation, editing, the shared
│   │                          shift-fact leaf module, and the pre-publish
│   │                          Constraint Validation Engine), rotaConflictService
│   │                          (Roster-based conflict detection),
│   │                          conflictResolutionService/conflictPriorityService/
│   │                          conflictInsightService/conflictRiskService/
│   │                          conflictSlaService (the enterprise resolution
│   │                          workflow, prioritisation, root-cause/impact,
│   │                          recurring-risk, and SLA-aging logic),
│   │                          recommendationService (Smart Recommendation
│   │                          Engine), leaveImpactService/leaveBalanceService
│   │                          (Leave Decision Support), mcVerificationService
│   │                          (AI-assisted MC document checks),
│   │                          availabilityVerificationService, mediaService
│   │                          (WhatsApp media download for MC uploads),
│   │                          flowCryptoService (WhatsApp Flow encryption),
│   │                          restPolicyService (weekend rest-day policy),
│   │                          rotaHolidayService (public holiday cache),
│   │                          rotaAiService (optional AI rota query),
│   │                          decisionLogService (cross-module audit log),
│   │                          searchService (Global Search), realtimeService
│   │                          (Socket.IO)
│   └── ...
├── data/
│   └── seed.js                — Seeds demo accounts/staff on first run
│                             (empty-collection check only — never overwrites
│                             real data)
└── models/                   — Mongoose schemas: User, Staff, Shift,
                                LeaveRequest, LeaveType, EmergencyBroadcast,
                                Session, SessionHistory, Meta, Roster,
                                Availability, Conflict, ConflictHistory,
                                DecisionLog, Holiday — see
                                `Bhargavi Venkatesh/database-schema.md` for the
                                full field-level reference
```

## Third-Party Services

| Service | Purpose |
|---------|---------|
| Meta WhatsApp Business API | Inbound and outbound WhatsApp messages for the leave-request bot, weekly schedule delivery, and emergency broadcasts |
| ngrok | Exposes the local Express server as a public HTTPS endpoint for Meta webhook verification during development |
| Socket.IO | Real-time push from backend to the Director's dashboard — a `conflicts:updated`/`emergency:updated` event fires on every relevant change so the Conflict table and Emergency Replacement list update live without polling |
| MongoDB Atlas | Cloud-hosted database (see Data Layer below) |
| OpenRouter | GenAI provider for `POST /api/rota/query-ai`, MC verification, and availability-document reading — see below |
| Cloudinary | Object storage for uploaded MC and availability documents (see `mediaService.js`) |

## Generative AI Services

**Integrated into the running application, three separate uses, all via
OpenRouter's OpenAI-compatible REST endpoint (`OPENROUTER_API_KEY`):**

1. `POST /api/rota/query-ai` (`backend/src/services/rotaAiService.js`) sends
   a generated month's roster data to an LLM and answers a free-text
   question about it (e.g. "who's working the most nights?"). Returns an
   explicit error if `OPENROUTER_API_KEY` isn't set, rather than silently
   failing.
2. `mcVerificationService.js` runs AI-assisted checks on uploaded medical
   certificates (see "Automated MC Verification" in
   `Bhargavi Venkatesh/use-cases.md`).
3. `availabilityVerificationService.js` reads an uploaded photo/PDF of a
   part-timer's availability (a handwritten note, a marked calendar, a
   screenshot) via an OpenRouter vision model and infers which days they're
   available — never blocks submission; any failure (missing key, network
   error, unreadable image) falls back to asking the person to type the
   days instead, rather than silently dropping the record.

An earlier version of this document claimed no GenAI was integrated — that
was true only of an earlier snapshot of the codebase.

Separately, AI (Claude Code) was used during development itself — see
`Bhargavi Venkatesh/ai-logs/` for session logs and `ai-reflection.md` for the
accompanying reflection. That is a development-process use, distinct from
the two runtime integrations above.

## Data Layer

MongoDB (Atlas, cloud-hosted), accessed via Mongoose. See
`Bhargavi Venkatesh/database-schema.md` for the full collection reference
and `er-diagram.md` for the relationship diagram. An earlier version of this
document specified Neon (serverless Postgres) — that was never implemented;
the actual, running database is MongoDB.

**File storage:** implemented via Cloudinary — `mediaService.js` downloads
the uploaded MC photo/PDF from Meta's Graph API and uploads it to Cloudinary,
storing the resulting URL in `LeaveRequest.mcDocument`. If that upload fails
(e.g. Cloudinary misconfigured, network error), the record falls back to a
placeholder string rather than blocking the leave application entirely. The
same Cloudinary integration also stores availability-submission documents
(photos/PDFs a part-timer uploads instead of typing their available days —
see `availabilityVerificationService.js` above), converting PDF pages to
JPGs first (`cloudinaryPdfPageAsJpg`) so the vision model can read them. An
earlier version of this document described Cloudinary as unimplemented —
that gap has since been closed.

## Authentication & Authorization

JWT-based authentication (`backend/src/middleware/auth.js`) layered with
role-based authorization (`backend/src/middleware/authorize.js`):
- `POST /api/auth/login` verifies email + bcrypt-hashed password, issues an
  8-hour JWT carrying `{ sub, email, name, portal, role, staffId }`.
  `PUT /api/auth/password` lets the logged-in user change their own password.
- Every other `/api/*` and `/debug/*` route is behind `requireAuth`
  middleware — no token, no access (`401`). `GET /webhook`, `POST /webhook`,
  `POST /webhook/flows`, `GET /healthz`, and `GET /` are the only routes
  reachable without a token (the WhatsApp webhook and Flow data-exchange
  endpoint must be publicly reachable by Meta; `/healthz` is a monitoring
  endpoint).
- On top of `requireAuth`, many routes add `requireRole("director")` (from
  `authorize.js`) — e.g. staff/leave-type management, availability decisions,
  emergency broadcasting, and every Monthly Schedule / Conflict Detection
  write — so a staff-portal token can authenticate but still gets `403` on
  Director-only actions.
- The frontend stores the token in `localStorage`, attaches it to every API
  call via `http.js`, and restores a session on page load by calling
  `GET /api/auth/me`. Any `401` response anywhere in the app force-logs-out
  back to the login screen.

## Cloud Deployment

| Layer | Service | Notes |
|-------|---------|-------|
| Frontend | Render (web service) | Runs a small Node wrapper (`frontend/serve.mjs`) serving the built `dist/` via `serve` — a Web Service rather than a static site, so it can resolve Render's dynamically-assigned `$PORT` portably (a plain static site config couldn't) |
| Backend | Render (web service) | Runs the Node/Express + Socket.IO server |
| Database | MongoDB Atlas | Free-tier cluster |
| File Storage | Cloudinary | MC and availability document uploads (see Data Layer above) |

Both services deploy together from a single Render Blueprint
(`render.yaml` at the repo root) — see [`../deployment.md`](../deployment.md)
for the full setup steps and required environment variables.

See [`../deployment.md`](../deployment.md) for the exact setup steps, public
URLs (once live), and required environment variables.

## Architecture Diagram

See [`architecture-diagram.md`](architecture-diagram.md) for the full system diagram (Mermaid source + PNG).
