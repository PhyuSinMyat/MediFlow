# EFAR — Emergency First Aid Response Workforce System

## Problem

EFAR is a Singapore-based private ambulance provider. Shift scheduling, leave management, and conflict resolution were previously handled informally through WhatsApp and spreadsheets. This project replaces that with:

- A web portal for the **Operations Director** (roster planning, leave approvals, emergency shift broadcasting, employee management)
- A self-service portal for **Paramedics, Drivers, and EMTs** (schedule view, leave requests, profile, password change)
- A **WhatsApp bot** for submitting leave requests conversationally, receiving weekly schedules, and responding to emergency shift-coverage broadcasts
- Real, JWT-based authentication protecting every API route

## Business Value — Leave & Conflict Detection (Bhargavi Venkatesh)

The top 5 features from this part of the system that matter most to EFAR as a business:

1. **Automatic Conflict Detection with Smart Auto-Resolution** — scans the roster for double-bookings, understaffed crews, and overtime breaches, then ranks real available replacement staff and can auto-assign coverage, so an ambulance is never discovered uncrewed on the day.
2. **Leave Impact & Decision Support** — before the Director approves or rejects a leave request, the system shows coverage % before/after and ranked replacement candidates, turning approval into an informed operational decision instead of a guess.
3. **WhatsApp Leave-Application Bot** — meets field staff on the channel they already use, but every request becomes a tracked, status-visible record with a reference ID, fixing "requests get lost in WhatsApp chats."
4. **Automated Medical Certificate (MC) Verification** — AI-checked sick-leave documents reduce both manual admin overhead and fraudulent-leave risk, flagging anything questionable for manual review.
5. **Conflict Intelligence Center (SLA tracking, recurring-risk detection, full audit trail)** — flags aging unresolved conflicts, surfaces chronic patterns (e.g. the same driver hitting overtime every week), and logs every decision with before/after impact for accountability.

## Task Allocation

| Student | Student ID | Responsibilities |
|---------|-----------|-----------------|
| Bhargavi Venkatesh | 253024C | Full-stack build: Paramedic/Driver self-service portal shell, WhatsApp leave-application bot, emergency shift broadcasting with live updates, MC document storage/verification, Conflict Detection & enterprise resolution workflows, MongoDB data layer, authentication, testing, deployment configuration |
| Phyu Sin Myat | 253441E | Operations Director dashboard sections (KPI cards, Schedule Health & Utilisation, Today's Ambulance Coverage, Smart Conflict Alerts, Workforce Availability Board); Staff (Paramedic/Driver) self-service Dashboard tab; the staff-side Apply Leave form (leave type selection + submission); Leave Type Management (admin-configurable leave catalog); Leave Coverage Status tracking; Staff Leave Management; Employee Database — onboarding/offboarding lifecycle, soft delete, and its professional redesign |
| Abdul Malik Shafiya Sulthana | 241369c | Auto-Scheduler / Monthly Schedule (rota) feature: real staff identity on sign-in (removing hardcoded mock data), single sign-in flow, combined Driver + Paramedic monthly calendar view for the Operations Director, rota generation logic, full 9-per-role seed data with idempotent top-up seeding, and live-roster slot-map migration |

## How to Run Locally

### Prerequisites

- Node.js 18 or later
- npm
- A MongoDB connection string (see [`deployment.md`](deployment.md) for how to get a free Atlas one in ~5 minutes)

### 1. Configure environment variables

```bash
cd backend
cp .env.example .env
# fill in MONGODB_URI (required) and JWT_SECRET (required — generate with:
# node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
```

The WhatsApp-related variables (`VERIFY_TOKEN`, `ACCESS_TOKEN`, `PHONE_NUMBER_ID`,
`DIRECTOR_PHONE`) are only needed if you want real WhatsApp messages to send —
the app runs fine without them (messages are logged to the console instead).

### 2. Start the backend

```bash
npm install
npm run dev
```

Server starts on **http://localhost:3001**. On first run against an empty
database, it seeds 22 default staff (Paramedics, Drivers, an EMT, and a few
part-time Drivers) and 2 demo login accounts:

| Email | Password | Portal |
|-------|----------|--------|
| `director@efar.com.sg` | `director123` | Operations Director |
| `kumar.raj@efar.com.sg` | `paramedic123` | Paramedic/Driver |

### 3. Start the frontend

```bash
cd frontend
npm install
npm run dev
```

App opens at **http://localhost:5173** — you'll land on the login page (use
the demo credentials above, or the "Quick Demo Access" buttons which
pre-fill them).

> **Shortcut:** once both `.env` files are set up and dependencies are
> installed once in each folder, `npm run dev` from the **repo root**
> starts both servers together in one terminal (via `concurrently`) — no
> need to keep steps 2 and 3 in separate windows every time.

### 4. Expose the backend for WhatsApp (optional)

```bash
npm install -g ngrok
ngrok http 3001
```

Copy the `https://xxxx.ngrok-free.app` URL, then:

1. Go to Meta Developer Console → Your App → WhatsApp → Configuration
2. **Callback URL:** `https://xxxx.ngrok-free.app/webhook`
3. **Verify Token:** whatever you set `VERIFY_TOKEN` to
4. Click **Verify and Save** → tick **messages** → Save

### 5. Run tests

```bash
# Frontend unit tests — pure logic, no server needed
cd frontend && npm test

# Backend unit tests — no server needed (own throwaway in-memory MongoDB)
cd backend && npm run test:unit

# Backend integration tests — several suites (auth-and-api.test.js,
# leave-type-api.test.js, staff-status-api.test.js, and part of
# leave-coverage-status.test.js) hit the REAL running backend directly,
# so start it first (step 2) before running this.
cd backend && npm run test:integration

# Everything above in one go (also needs the backend running first)
cd backend && npm test
```

Optional Selenium end-to-end smoke tests (Director-side click-through
against the real running app in headless Chrome — needs both the backend
*and* frontend already running per steps 2-3):

```bash
npm run test:selenium   # from the repo root
```

## Deploying to the cloud

See [`deployment.md`](deployment.md) for the full Render (frontend + backend)
+ MongoDB Atlas setup, using the `render.yaml` Blueprint already in this repo.

## Environment Variables

Copy `.env.example` to `.env` in each folder and fill in real values.
See [`deployment.md`](deployment.md) for the full variable reference.

## Project Structure

```
fsa-assignment/
├── package.json                     # Root convenience scripts:
│                                     #   npm run dev (both servers together),
│                                     #   npm run test:selenium (E2E, below)
│
├── e2e/                             # Selenium end-to-end smoke tests
│   └── Bhargavi Venkatesh/          #   (drives the real running app in headless Chrome)
│
├── design/                          # System design documentation
│   ├── problem-statement.md
│   ├── architecture.md
│   ├── architecture-diagram.md
│   ├── er-diagram.md
│   ├── Bhargavi Venkatesh/          # Design docs — leave/conflict workflow, both portals
│   ├── Phyu Sin Myat/               # Design docs — Leave Type Mgmt, Leave Coverage, Employee Lifecycle
│   │   └── use-cases.md / api-documentation.md / database-schema.md
│   └── Abdul Malik Shafiya Sulthana/ # Design docs — Auto-Scheduler / Monthly Schedule
│
├── Bhargavi Venkatesh/
│   ├── ai-logs/                      # AI usage logs (.jsonl), one file per session
│   └── ai-reflection.md              # Reflection on AI's role in this project
│
├── Phyu Sin Myat/
│   ├── ai-logs/                      # AI usage logs (.jsonl), one file per session
│   └── ai-reflection.md              # Reflection on AI's role in this project
│
├── Abdul Malik Shafiya Sulthana/
│   ├── ai log/                       # AI usage logs, one file per session
│   └── ai-relection.md               # Reflection on AI's role in this project
│                                      # (folder/file names above are this student's own —
│                                      #  kept as-is rather than renamed unilaterally)
│
├── frontend/                        # React + Vite application
│   ├── src/
│   │   ├── App.jsx, http.js, theme.js, toast.js   # Shell, API client, shared styling
│   │   └── AvailabilityManagement/ ConflictCenter/ DecisionHistory/
│   │       EmployeeDatabase/ GlobalSearch/ LeaveManagement/
│   │       LeaveTypeManagement/ MonthlySchedule/ StaffDashboard/
│   │       StaffLeave/                            # One folder per feature area
│   ├── tests/                       # Bhargavi Venkatesh/, Phyu Sin Myat/,
│   │                                 #   Abdul Malik Shafiya Sulthana/
│   ├── dist/                        # Production build output (git-ignored, not committed)
│   ├── package.json
│   └── .env.example
│
├── backend/                         # Node.js + Express API
│   ├── src/
│   │   ├── index.js                 # App bootstrap (Express, Socket.IO, seed)
│   │   ├── db.js                    # MongoDB connection
│   │   ├── migrate.js               # One-off data.json → MongoDB migration
│   │   ├── config/                  # env.js — environment config loader
│   │   ├── controllers/             # Request handlers (auth, rota, leave, leaveType,
│   │   │                            #   shift, schedule, availability, emergency, staff,
│   │   │                            #   conflict, dashboard, decision, search, session,
│   │   │                            #   webhook, health, debug)
│   │   ├── routes/                  # Express route definitions + index.js
│   │   ├── services/                # Business logic (rota, schedule, bot, whatsapp,
│   │   │                            #   realtime, holidays, leave balance, recommendation,
│   │   │                            #   conflict resolution, decision log, and more)
│   │   ├── middleware/              # auth, authorize, validate
│   │   ├── models/                  # Mongoose schemas (15 collections)
│   │   └── data/                    # seed.js + holidays.json
│   ├── scripts/                     # One-off migration/backfill scripts (run once, kept for reference)
│   ├── utils/                       # rota CSV, leave-date, and rota helpers
│   ├── tests/                       # Bhargavi Venkatesh/, Phyu Sin Myat/,
│   │                                 #   Abdul Malik Shafiya Sulthana/
│   ├── package.json
│   └── .env.example
│
├── render.yaml                      # Render Blueprint (frontend + backend)
├── deployment.md
└── README.md
```
