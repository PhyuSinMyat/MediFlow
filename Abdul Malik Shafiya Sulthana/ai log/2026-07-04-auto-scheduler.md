# Session Log — Auto Scheduler: Real Names, Single Sign-In & Combined Monthly Calendar
**Date:** 2026-07-04
**Tool:** Claude Code (Claude Fable 5)

---

## 1. Show real database names when staff sign in

**Asked:** Logging in as `kumar.raj@efar.com.sg` showed the name "John" in the paramedic UI instead of Kumar Raj. Use the names stored in the database when users sign in to their own accounts.

**Response:** Found the cause: the paramedic portal rendered a hardcoded `MOCK_STAFF` object ("John Tan"), and the logged-in `user` object — which already carries the real name from the backend login response — was never passed into the portal shells. Passed `user` into both `ParamedicShell` and `DashboardShell` from the app root. The paramedic shell now builds its identity from the logged-in account plus a fetch of `/api/staff/:id` (for the phone number), replacing `MOCK_STAFF` everywhere: sidebar, top bar, profile tab, leave tab, and sign-out dropdown. `MOCK_STAFF` was deleted. The leave tab now filters requests by the real phone from the Staff record. The director's top bar shows the director account's real name instead of the hardcoded "MediFlow". Station and emergency contact aren't stored in the database, so those keep placeholder defaults.

**Outcome:** Accepted — verified via API that login returns `name: "Kumar Raj"`.

---

## 2. Single Sign In button on the login page

**Asked:** Remove the "Sign In as Paramedic / Driver" and "Sign In as Operations Director" buttons; keep one button called **Sign In**.

**Response:** Removed the "QUICK DEMO ACCESS" divider and both demo buttons from `LoginPage`, and simplified `handleLogin` to only use the typed email/password (removed the demo-credential override parameters).

**Outcome:** Accepted.

---

## 3. Combined Driver + Paramedic monthly calendar (Operations Director)

**Asked:** In the director's Monthly Schedule, combine drivers and paramedics together and show it as a month calendar, with all staff names and roles in one cell — e.g. on 1 July, all 9 ambulances and the staff crewing them.

**Response:** Rewrote `DirectorMonthlyTab` (`frontend/src/App.jsx`) to fetch **both** rotas (Driver + Paramedic) for the month at once. The tab now opens in a **Calendar view**: a 7-column month grid where each day cell lists ambulances A1–A9, each with its driver (indigo) and paramedic (teal) by name — slot n of each role pairs as the crew of AMB-0n. Clicking a day opens a detail card with a full table (Ambulance | Driver | Paramedic with role badges) plus anyone on approved leave that day. Kept the old per-role editable table behind a **"Role Grid"** toggle so cell editing and CSV export still work; **Publish** is available in both views, and the status badge shows PUBLISHED only when both roles' rotas are published. Verified the frontend builds cleanly (`npm run build`).

**Outcome:** Accepted.

---

## 4. Name all staff in the database (remove "unassigned")

**Asked:** Instead of rota slots showing "unassigned", give all staff in the database real names.

**Response:** Root cause: the DB only had 4 staff (2 paramedics, 1 driver, 1 EMT), so most of the 9 slots per role had no one mapped and the UI fell back to "unassigned". Expanded the seed data (`backend/src/data/seed.js`) to a full complement — **9 named paramedics** (Kumar Raj, Nur Aisyah, Priya Nair, Siti Rahimah, Ryan Chong, Deepa Krishnan, Benjamin Ong, Grace Teo, Farhan Yusof) and **9 named drivers** (Marcus Ho, Daniel Tan, Reza Malik, Jamal Hassan, Ahmad Faizal, Desmond Lee, Vikram Pillai, Terry Chua, Hafiz Rahman), plus EMT Sarah Lim. Changed seeding from "only when empty" to an idempotent **top-up** on every server start (`$setOnInsert` upsert by staff id) so existing records are never overwritten and re-runs insert nothing (verified with two runs). Also ran a one-off migration against the live DB to refresh the already-generated July rosters' slot maps with the new names, preserving all cell edits and publish status (temp scripts deleted afterwards). End-to-end API check: July Driver rota returns `D1=Marcus Ho … D9=Hafiz Rahman`; Paramedic rota returns `D1=Kumar Raj … D9=Farhan Yusof`.

**Outcome:** Accepted — verified against the running backend.

---

## 5. Session log file

**Asked:** Summarize the session as a markdown log; recreated twice afterwards (the first copy was deleted, the second was committed to `main` by accident and redone on the `rota` branch).

**Response:** Written to `Abdul Malik Shafiya Sulthana/ai-logs/claude/2026-07-04-auto-scheduler.md`, matching the repo's existing per-teammate convention (as used by `Bhargavi Venkatesh/ai-logs/claude/`).

**Outcome:** This file.

---

## Notes / follow-ups

- The account email in the database is `kumar.raj@efar.com.sg` (the request mentioned "kuamar.raj", which doesn't exist).
- The July **Driver** rota was already in draft state before this session — it needs to be published from the Monthly Schedule tab for staff to see it.
- The paramedic **Dashboard** tab still uses a hardcoded demo `SCHEDULE` for shift stats (only the name/identity was in scope); the Monthly Schedule tab uses the real published rota.
- No commits were made by the assistant — all code changes are in the working tree.

