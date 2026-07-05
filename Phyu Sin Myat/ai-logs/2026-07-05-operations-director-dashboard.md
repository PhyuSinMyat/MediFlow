# Session Log — Operations Director Dashboard
**Date:** 2026-07-05
**Tool:** Claude Code (Claude Sonnet 5)

---

## 1. KPI Cards section

**Asked:** Build out the Dashboard tab's placeholder ("Coming Soon — Week 15") into a real Operations Director dashboard, starting with 8 KPI cards designed in Figma (Total Staff, Working Today, Active Ambulances, Schedule Coverage, Staff On Leave, Leave Requests, Coverage Conflicts, Overtime Risk).

**Response:** Explored the codebase first to find what data already existed (`/api/staff`, `/api/shifts`, `/api/leave`, `/api/conflicts`, `/api/rota`) before writing anything. Added a new `GET /api/dashboard/summary` endpoint (`backend/src/controllers/dashboardController.js`, `backend/src/routes/dashboardRoutes.js`) aggregating live counts from Staff/Shift/LeaveRequest/Conflict collections, and rendered it as 8 cards in `DashboardTab` (`frontend/src/App.jsx`). Flagged upfront that Schedule Coverage % and Overtime Risk have no real calculation anywhere in the app yet, so those two stayed hardcoded pending your call on the other six being live.

**Outcome:** Accepted, then squeezed tighter (smaller padding/fonts, 4-per-row fixed grid) after seeing it rendered too spaced out on screen.

---

## 2. Dashboard read from the wrong data model (Shift vs Roster)

**Asked:** After generating July's schedule via the Auto Scheduler, the dashboard's "Working Today" and "Active Ambulances" stayed at 0.

**Response:** Traced the actual code paths instead of guessing: the dashboard's KPIs queried the `Shift` collection, but the Auto Scheduler / Monthly Schedule feature writes to a completely separate `Roster` collection (day-by-day slot codes, not per-staff shift rows) — the two features had never been connected. Confirmed via `Shift.create(...)` call-site search that `Shift` docs are basically never populated in normal use. Reworked the dashboard's staffing/ambulance calculations to read from `Roster` instead, reusing the exact slot semantics (`D1`–`D8` deployable, `D9` standby) already used by `DirectorMonthlyTab`'s `crewsFor()`.

**Outcome:** Accepted — confirmed correct fleet-size (12, per your call, even though Roster only models 9 slots) and draft-vs-published semantics (draft counts too, per your call) before implementing.

---

## 3. Backend was resetting on every restart (in-memory MongoDB)

**Asked:** Why does the July schedule keep disappearing?

**Response:** Checked `backend/src/db.js` — no `MONGODB_URI` was configured, so the backend falls back to an ephemeral in-memory MongoDB that's wiped on every process restart. Every backend file I'd just edited (to wire the dashboard to Roster data) had triggered a `nodemon` auto-restart, silently erasing the generated schedule each time. Explained this clearly and walked through setting up a persistent MongoDB Atlas cluster as a follow-up (`backend/.env` → `MONGODB_URI`), then separately diagnosed a `querySrv ECONNREFUSED` DNS error during that setup (confirmed it was a transient DNS blip, not a config mistake, by resolving the same SRV record directly and getting a valid answer).

**Outcome:** Accepted — you chose to defer connecting Atlas for now (removed `MONGODB_URI` again) and continue development against the in-memory DB.

---

## 4. Schedule Health & Utilisation section

**Asked:** Build the second dashboard section from a Figma mockup — a semicircle "Schedule Health Score" gauge (0–100, 5 colour bands), 4 utilisation bars, and a 7-day coverage trend chart.

**Response:** Flagged that several numbers in the mockup had no existing formula anywhere in the codebase (the composite health score, "Backup Readiness," the fleet-size denominator) and got explicit decisions before implementing: weighted-average-minus-conflict-penalty for the score, a fixed target of 5 for "fully backed up," Mon–Sun for the trend window. Built the gauge first with CSS `conic-gradient` + a rotated needle div (to avoid risky hand-derived SVG arc math with no browser available to render-check it), then rebuilt it as real SVG arcs with `strokeLinecap="round"` after you asked for a more polished, Figma-accurate look — verified the arc/needle trigonometry numerically in Node rather than visually, since no browser tool was available in this environment. Fixed a real bug you caught from a screenshot: at score ≈50 the needle pointed straight up through the score text — shortened the needle and repositioned the text with a verified 6px clearance on both sides. Replaced a straight-line trend chart with a monotone cubic spline (same technique as d3's `curveMonotoneX`) so the curve can't visually overshoot past a segment's real min/max, and added a hover tooltip with a larger invisible hit-target than the visible dot.

**Outcome:** Accepted after two follow-up fixes (gauge overlap bug, "Fair" vs "At Risk" band colours being too visually similar).

---

## 5. Today's Ambulance Coverage section

**Asked:** Build the third section — a per-ambulance crew table with filters, search, and status pills, from a Figma mockup showing 8 ambulances.

**Response:** Pointed out the mockup's 8 ambulance rows didn't match what the Roster system actually models (9 slots), and that the mockup's 4 stat cards didn't even add up to the number of rows shown — got your decisions on row count (9, matching real data), what "At Risk" should mean (linked to a real open Conflict record, matched by ambulance code or staff name), and urgency rules before building the real per-slot table and status logic (`Covered` / `Missing Driver` / `Missing Medic` / `Backup` / `At Risk`).

**Outcome:** Accepted, then corrected: you pointed out that on a slow day, not every ambulance runs — an ambulance with *both* roles empty isn't "understaffed," it's simply not needed that day. Introduced a distinct `not-scheduled` status, excluded it from the Understaffed count/filter, and dimmed those rows in the UI instead of showing a red "Assign Replacement" button on ambulances nobody was trying to staff.

---

## 6. Smart Conflict Alerts section

**Asked:** Build the fourth section, but since the underlying Conflict Detection logic (built by a teammate) isn't something you understand well yet, only wire up the real data connection and hardcode/placeholder everything else.

**Response:** Surfaced the top 3 open Conflict records (sorted by severity, then recency) using only real fields already in the database (`type`, `staff`, `shift1`, `shift2`, `date`, `severity`) — no invented wording. Wired "View All Conflicts" to actually switch to the Conflict Detection tab (reused the same `goToX` callback pattern already used elsewhere in the app), rather than leaving it a dead link. Action buttons and icon choices were left as clearly-labelled placeholders per your instruction, since the real resolution workflow depends on logic you hadn't reviewed yet.

**Outcome:** Accepted, then squeezed tighter to match the visual density of the other sections.

---

## 7. Workforce Availability Board section

**Asked:** Build the fifth and final section — On Duty / Available Backup / On Leave / Off Day staff counts with preview lists, from a Figma mockup.

**Response:** Flagged that the mockup's 5 category counts didn't sum to its own stated "32 total staff" — built a strict, mutually-exclusive partition instead (every staff member falls into exactly one bucket) after you decided how "MC/Unavailable" and "Available Backup" should be defined using real data (merged MC into On Leave; Available Backup = whoever's on the D9 standby slot today). Verified programmatically that the 4 counts always sum to `totalStaff`. Then did a full visual polish pass on request — status badges per card, a low-backup warning banner, an expandable "+N more" staff list (a real expand/collapse, not a placeholder), and responsive 4/2/1-column layout via a small scoped `<style>` block (the app has no CSS/Tailwind pipeline, so this was the simplest way to get real `:hover` and `@media` behaviour).

**Outcome:** Accepted, then squeezed tighter to match the rest of the dashboard.

---

## 8. Git commit history for the whole dashboard

**Asked:** Commit the dashboard work — but since the rubric specifically rewards *regular* commits, not one big drop, split it into multiple meaningful commits instead of a single commit.

**Response:** Since all the work had landed in the same two files (`App.jsx`, `dashboardController.js`) across the whole session rather than as separate saved snapshots, reconstructed 5 intermediate states by peeling back later sections' code from the final version, verified each stage actually builds (`vite build` / `node --check`) before committing it, then restored the next layer and repeated — ending with 5 commits (KPI Cards → Schedule Health → Ambulance Coverage → Conflict Alerts → Workforce Board), each independently buildable, with the final restored state byte-diffed against a backup to confirm nothing was lost.

**Outcome:** Accepted — verified the live backend still served `/api/dashboard/summary` correctly after the reconstruction.

---

## 9. AI reflection document scaffold

**Asked:** Create an AI reflection document like teammates Bhargavi Venkatesh and Abdul Malik Shafiya Sulthana have, to meet the C2 rubric criterion.

**Response:** Matched their existing format exactly (`Where AI added real value` / `Where you rejected or changed a suggestion` / `Overall`), filling in factual `Context:` bullets from this real session, but left every reflective paragraph blank on purpose — the C2 rubric grades personal judgment, and Bhargavi's own document already models AI declining to write those paragraphs for the same reason.

**Outcome:** Accepted.

---

## Notes / follow-ups

- Schedule Coverage % (93.3, hardcoded) and Overtime Risk (1, hardcoded) still need a real calculation once those features exist — flagged in code comments in `dashboardController.js`.
- Backend `MONGODB_URI` isn't currently set, so all dashboard data resets on every backend restart — see item 3. Atlas setup steps are in `deployment.md`.
- Reassignment actions in Ambulance Coverage and resolution actions in Conflict Alerts are placeholders (show a toast, don't write anything) — intentionally deferred pending real workflows.
- The Ambulance fleet size (12) is a fixed constant, not derived from data — the Roster system only models 9 slots, so 3 of the 12 aren't tracked anywhere yet.
