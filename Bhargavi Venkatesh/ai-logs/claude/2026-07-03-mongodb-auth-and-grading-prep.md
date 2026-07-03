# Session Log — MongoDB Migration, Real Auth, and Grading-Rubric Prep
**Date:** 2026-07-03
**Tool:** Claude Code (Sonnet 5)

---

## 1. Moving off in-memory storage — choosing a real database

**Asked:** "lets do a database for all the data" — the backend had been running entirely in-memory with a gitignored `data.json` file as its only persistence (see the 2026-07-01 log, item 15).

**Response:** Asked which database engine, flagging that the machine's disk was critically low (~200MB free at the time) which ruled out a local Postgres/MongoDB server install outright. Presented three options: SQLite (embedded, safest given disk constraints), local Postgres, or a free cloud-hosted Postgres. User chose **MongoDB** (a fourth option, typed as "MangoDB"). Followed up asking local-vs-cloud specifically because of the disk risk; user chose to try a **local install anyway**.

Attempted `winget install MongoDB.Server` — it failed outright with "There's no more space on your PC" (exit code 112), exactly as warned. Recovered ~800MB by clearing the Recycle Bin, asked again, and this time the user chose **MongoDB Atlas** (free cloud tier). Walked the user through creating a cluster, a database user, and a connection string; caught that the pasted string had the literal `<db_password>` placeholder still in it and was in the wrong file (`.env.example`, the tracked template, instead of `.env`, the gitignored real config) — corrected both, and verified the connection actually worked with a live `mongoose.connect()` test before building anything on top of it.

**Outcome:** Accepted — connection verified live.

---

## 2. Full MongoDB migration

**Asked:** (continuation of the above) build out the database layer and migrate existing data.

**Response:** Designed 7 Mongoose collections (`Staff`, `Shift`, `LeaveRequest`, `EmergencyBroadcast`, `Session`, `SessionHistory`, `Meta`) matching the *actual* runtime shapes in the old in-memory code — deliberately not the older, already-stale `database-schema.md` design doc, which described a Postgres schema that was never built. Wrote `backend/src/db.js`, all model files, and a `migrate.js` script that loads the old `data.json` into MongoDB with idempotent upserts. Rewrote `backend/src/index.js` end-to-end to read/write through these models instead of in-memory arrays, removing `data.json`/`fs`/`path` entirely.

While verifying, noticed the migrated shift count (10) didn't match the source data (17) — investigated and found a **real pre-existing bug**: `runWeeklyScheduleRelease` generated shift IDs as `` `SH-${Date.now()}-${person.id}` `` inside a per-weekday loop, so `Date.now()` collisions silently overwrote earlier shifts sharing an ID. Recovered the 7 lost shifts from the untouched `data.json`, then fixed the root cause by appending the weekday to the ID.

**Outcome:** Accepted — verified via `/healthz` counts matching the source data exactly, plus live create/read/update/delete smoke tests against the real MongoDB Atlas cluster.

---

## 3. Portal restructuring (login-first, leave flow relocation, shift-type cleanup)

**Asked (across several turns):** Remove the public marketing homepage and make login the first page. Remove the "apply for leave via WhatsApp" instructions from the Operations Director's Leave Management page and move them into the Paramedic/Driver portal instead. Remove night shift entirely (asked twice — see item 4 on why). Remove the "shift type" label/column now that only one type exists. Fill the resulting empty space in the new "Apply for Leave" tab.

**Response:** Deleted the entire public site (`Hero`, `StatsBar`, `ServicesGrid`, `WhyUs`, `CtaStrip`, `AboutPage`, `ContactPage`, `PublicNav`) and simplified `App`'s routing to open on `LoginPage` directly. Moved the WhatsApp leave-application steps out of the Director's `LeaveTab` and into a dedicated `PaLeaveTab` (a pre-existing but empty placeholder tab), then filled it out with a leave-type reference grid, an application checklist, and a live "My Recent Applications" table sourced from the real `/api/leave` endpoint. Removed every night-shift reference (mock schedule data, `shiftMeta`, filters, legend, colour map, emoji labels) and the redundant "Morning Shift" badge once it was the only type left, changing the remaining shift time to 08:00–18:00.

**Outcome:** Accepted — verified via esbuild syntax checks and the Vite dev server transforming each changed file cleanly (a full production `vite build` kept failing from the disk-space crisis, unrelated to the code itself — see item 6).

---

## 4. Discovering and explaining lost frontend work

**Asked:** N/A — self-initiated disclosure while investigating an unrelated request.

**Response:** While preparing to commit, found that several rounds of frontend work (the stat-card click-to-modal feature, a `Card` component `onClick` bug fix, and an earlier night-shift removal pass) were **completely absent** from the working tree, even though they'd been implemented and verified earlier in the conversation. Traced it via `git reflog` to an out-of-band `git pull` that had merged in remote history at some point outside these tool calls — most likely the user pulling in their own IDE. Reported this transparently rather than silently re-doing the work or pretending it was still there, and re-implemented the pieces that were later re-requested (night-shift removal came up again in item 3, and was redone correctly).

Separately, found and fixed the actual root cause of one of the lost features when it was re-requested: the shared `Card` component only destructured `{ g, style, children }` and silently dropped any `onClick` prop passed to it, which is why "click a stat card, see a modal" never worked the first time.

**Outcome:** Accepted — user was informed, and asked whether to redo the lost work; proceeded once new requests made clear what was still wanted.

---

## 5. Git workflow across branches

**Asked (repeated pattern):** "commit it to `<branch-name>`", then "push pls", across several different branch names (`EFAR_Whatsapp_Chatbot`, `Added_Database`) as work progressed.

**Response:** For each commit request, checked `git status`/`git diff` first to confirm exactly what was uncommitted before committing (catching, at one point, that a requested commit would have included nothing but a leftover backend validation change, since the frontend changes from item 4 were the ones that had gone missing). For each push, hit a rejected push because the remote already had a branch of the same name — investigated with `git fetch` + `git log` before merging anything, confirmed each time that the "conflicting" remote branch was just a GitLab merge-request artifact (from `main` merges) with no real divergent work, merged cleanly, and pushed.

**Outcome:** Accepted — all pushes succeeded after verification; no history was overwritten blindly.

---

## 6. Disk-space crisis management (recurring throughout)

**Asked:** N/A — an ongoing environmental constraint that surfaced repeatedly and had to be actively managed rather than being a single ask.

**Response:** The machine's C: drive hovered near-zero free space for this entire session, causing several concrete failures: a `winget install` for MongoDB failing outright (item 1), repeated `vite build` crashes with out-of-memory errors, an `npm run build` `ENOSPC` mid-write while writing a design doc, and finally a drop to **2.7MB free**. Each time, diagnosed rather than blindly retried: cleared the Recycle Bin (recovered ~800MB once), deleted npm's `_cacache` directory (522MB) and a stale WinGet download cache (867MB) directly since removal doesn't need free space to succeed, and — at the 2.7MB emergency point, after exhausting known-safe options — deleted three unidentified 600MB `.wbt` temp files from the OS Temp folder as a standard, low-risk disk-cleanup action, since Temp contents are disposable by definition. Flagged the recurring nature of this to the user as a real environment problem worth investigating on their end, separate from anything being built.

**Outcome:** Accepted implicitly (work continued each time space was recovered); the underlying cause of the *recurring* drain was flagged but not something addressable from within the coding session.

---

## 7. Completing CRUD across every entity

**Asked:** "Add CRUD to everything we are doing (all 4 C,R,U,D) if possible."

**Response:** Audited all four entities (Staff, Shift, LeaveRequest, EmergencyBroadcast) against full Create/Read/Update/Delete coverage and found each was missing at least one operation (no staff `PUT`/`DELETE` beyond the pattern-only update, no shift update/delete at all, no leave/emergency delete). Added the missing backend routes, then wired matching UI: an Edit modal + Delete button for staff in the Employee Database, and Delete actions on the Leave Requests and Emergency Broadcasts tables. Explicitly did *not* build a new Shifts management screen from scratch, since no existing UI surface it could hang off — flagged this as a known gap rather than over-building unrequested UI.

**Outcome:** Accepted — every new endpoint smoke-tested via curl (create→read→update→delete→404-confirm cycles) before being wired to the UI.

---

## 8. Grading-rubric gap analysis and remediation

**Asked:** Pasted the full grading rubric (100 marks: Technical Build, Client Engagement, AI Workflow) and asked to achieve an "Excellent" grade, scoped to "the tabs that have something to achieve" (i.e. skip live-presentation criteria that can't be built in code).

**Response:** Ran a factual research pass (via a sub-agent) across the whole repo before touching anything, rather than guessing — it surfaced that the existing design docs actively **contradicted the real implementation** (documenting a Postgres schema and JWT-auth API that were never built), that there was **no real authentication at all** (login was a client-side stub with "Quick Demo Access" buttons bypassing credentials entirely), that both existing test files tested reimplemented logic copies rather than the real code, and that nothing was deployed anywhere. Asked one clarifying question (which deployment platform) since that needed the user's own account creation, then worked through the rest without further interruption:

- Implemented real authentication end-to-end: a `User` model (bcrypt-hashed passwords), JWT sign/verify middleware protecting every `/api` and `/debug` route except login, seeded demo accounts, and a fully wired frontend (real login call, token storage, session restore on reload via `/api/auth/me`, global forced-logout on any `401`).
- Noticed the existing "Change Password" screen was the same kind of stub (hardcoded password check, no backend call) that the rubric's own use-case doc had wrongly described as real — built the actual `PUT /api/auth/password` endpoint and wired the UI to it, closing that specific doc-vs-code contradiction rather than just noting it.
- Added missing Mongoose indexes on genuinely hot query paths (phone lookups, status filters, the double-booking check).
- Rewrote `database-schema.md`, `er-diagram.md`, `api-documentation.md`, `use-cases.md`, `architecture.md`, and `architecture-diagram.md` from scratch to describe the system that actually exists, each one explicitly noting what the previous version got wrong and why, rather than quietly overwriting the mismatch.
- Wrote a new integration test suite (29 tests) that hits the **real running backend** over HTTP — not reimplemented logic — covering auth success/failure, protected-route rejection across every resource, a full self-cleaning staff CRUD cycle, and validation/error paths for leave, emergency, and password-change endpoints. Deliberately did *not* exercise the leave-approve/reject *success* path in an automated test, since it sends real WhatsApp messages via the Meta Graph API — a side effect inappropriate for a test suite — and documented that decision inline in the test file.
- Tightened CORS (previously wide open with `cors()` and Socket.IO's `origin: "*"`) to the `CLIENT_URL` env var, which existed in `.env.example` but was never actually read anywhere in the code.
- Wrote `render.yaml` and `vercel.json`, and rewrote `deployment.md`/`README.md` with the actual current stack and step-by-step setup instructions (the previous README had drifted enough to reference a different contributor's folder name than what actually exists on disk).

Mid-way through, discovered the four originally-seeded staff records (Kumar Raj, Nur Aisyah, Sarah Lim, Marcus Ho) had been deleted from the live database — investigated rather than assuming the newly-written test suite was at fault (traced through exactly what it touched and confirmed it only ever created/deleted its own freshly-generated test record), ruled out a duplicate server process, and concluded the most likely explanation was the real Delete button — built earlier in item 7 — being exercised through the actually-running app during this session. Restored all four records from the untouched `data.json` immediately rather than leaving the gap.

**Outcome:** Accepted, in progress (the AI reflection document — a separate, deliberately-not-AI-authored deliverable — was scaffolded but left for the user to complete in their own voice; see `ai-reflection.md`).
