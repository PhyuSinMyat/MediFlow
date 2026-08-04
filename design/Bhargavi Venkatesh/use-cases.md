# Use Cases — EFAR Platform

Covers both portal roles: **Operations Director** (`DashboardShell`) and
**Paramedic / Driver / EMT** (`ParamedicShell`), referred to below as
"staff". Where an earlier version of this document described features that
were never built (see UC-05's note), it's been corrected to match the real,
running code in `frontend/src/App.jsx` and `backend/src/index.js`.

## Business Value Summary — Leave & Conflict Detection

The five features below are the ones most beneficial to EFAR as a business, in order of impact:

1. **Automatic Conflict Detection with Smart Auto-Resolution** (`rotaConflictService.js`, `conflictResolutionService.js`) — catches double-bookings, understaffed crews, and overtime breaches before they become a same-day emergency, and can auto-assign a ranked replacement.
2. **Leave Impact & Decision Support** (`leaveImpactService.js`, `GET /api/leave/:id/impact`) — shows coverage before/after and ranked replacements at the moment of approval, not after the fact.
3. **WhatsApp Leave-Application Bot** (`botService.js`, `whatsappService.js`) — converts the informal WhatsApp channel staff already use into tracked, status-visible `LeaveRequest` records.
4. **Automated MC Verification** (`mcVerificationService.js`) — AI-checks uploaded medical certificates, cutting manual review effort and fraudulent sick-leave risk.
5. **Conflict Intelligence Center** (`conflictSlaService.js`, `conflictRiskService.js`, `decisionLogService.js`) — SLA aging alerts, recurring-risk detection, and a full decision audit trail for accountability.

---

## UC-00: Log In

**Actor:** Director or Staff
**Trigger:** User opens the app (there is no public landing page — the app opens directly on the login screen) and submits the login form.

**Main Flow:**
1. User enters their email and password and clicks **Sign In** (or clicks a "Quick Demo Access" button, which submits one of the two seeded demo accounts).
2. Frontend calls `POST /api/auth/login`.
3. Backend looks up the user by email, compares the password against the stored bcrypt hash, and — on success — signs a JWT (8-hour expiry) containing the user's id, email, name, portal (`director`/`staff`), role, and linked staff ID.
4. Frontend stores the token in `localStorage` and routes to `DashboardShell` (portal `director`) or `ParamedicShell` (portal `staff`).
5. On every subsequent app load, the frontend calls `GET /api/auth/me` with the stored token to restore the session without re-entering credentials.

**Edge Cases / Alternative Flows:**
- Wrong email or password → `401`, form shows "Invalid email or password."
- Missing email or password → `400`, form shows "Please enter both email and password."
- A stored token that has expired or been tampered with → `GET /api/auth/me` returns `401`, the frontend clears the token and returns to the login screen instead of showing a broken dashboard.
- Any API call made while the token has expired mid-session (e.g. after 8 hours of an open tab) → that call gets `401`, which the frontend catches globally and force-logs-out to the login screen.

---

## UC-01: View Dashboard (Staff)

**Actor:** Staff
**Trigger:** User logs in and lands on the Dashboard tab.

**Main Flow:**
1. System displays the next upcoming shift: date, time (08:00–18:00), ambulance unit, and paired partner.
2. System shows four monthly stat cards: total working days, approved leave days, pending leave days, and remaining annual leave balance (14 days/year minus approved days).
3. System lists the next 8 upcoming working shifts in chronological order with date, time, ambulance unit, partner, and partner's role.

**Edge Cases / Alternative Flows:**
- If no upcoming shifts exist, the "Next Shift" card displays "No upcoming shifts scheduled."
- There is currently only one shift type (morning, 08:00–18:00) — the earlier "night shift" concept has been removed, so no shift-type label is shown anywhere in this portal.

---

## UC-02: View Monthly Schedule (Staff)

**Actor:** Staff
**Trigger:** User clicks the "Monthly Schedule" tab.

**Main Flow:**
1. System displays the current month's calendar with day-of-week headers (Sun–Sat).
2. Each day cell is colour-coded: Working Day (indigo), Approved Leave (green), Pending Leave (yellow), Rest Day (grey).
3. User clicks the left/right arrows to navigate to an adjacent month.
4. User clicks a working-shift day cell to open a shift detail panel showing: formatted date, ambulance unit, shift hours, and paired partner (name, role).
5. User clicks × to close the detail panel.

**Edge Cases:**
- Clicking a Rest Day or Leave cell does nothing; no detail panel appears.
- Navigating to a month with no schedule data shows all days as Rest Day.

---

## UC-03: Apply for Leave (WhatsApp Bot)

**Actor:** Staff
**Trigger:** User sends the message "leave" to the EFAR Operations Bot on WhatsApp. The "Apply for Leave" tab in the portal shows this same flow as a numbered reference and links directly to WhatsApp.

**Main Flow:**
1. Bot replies asking for the user's full name.
2. User provides their name; bot confirms and asks for their role (Driver/Paramedic/EMT).
3. User states their role; bot confirms and asks for the leave date(s).
4. User provides the date(s) (e.g. "10 Jul 2026" or "10–12 Jul 2026"); bot confirms and asks for their Ambulance ID.
5. User provides the Ambulance ID; bot confirms and asks for the leave type (Medical Leave / Annual Leave / Emergency Leave / Unpaid Leave).
6. User states the leave type; bot confirms and, if Medical Leave was chosen, asks for a supporting document (photo/PDF of the MC); otherwise the user types "skip".
7. Bot confirms receipt, saves the request with status `pending`, and returns a reference code (e.g. `LR-1783062180357`).
8. Request appears immediately in the Operations Director's "Leave Requests" list, and in the applicant's own "My Recent Applications" table in their portal.

**Edge Cases / Alternative Flows:**
- Leave dates outside the year 2026 (past or future) are rejected with an explicit message asking for a 2026 date — leave can currently only be applied for within 2026.
- A date with no year at all is rejected, asking the user to include one.
- If Medical Leave is selected and no document is uploaded (and the user hasn't typed "skip"), the bot re-prompts: "MC is required for Medical Leave."
- If the user sends an unrecognised value at any step (e.g. an invalid role), the bot re-asks the same question with a validation message.
- If a session goes stale (the step index no longer matches a known question — e.g. after a code change), the bot tells the user their session expired and to type "leave" again; the abandoned session is archived (not deleted) with reason `expired`.
- **Emergency shortcut:** typing `ACCEPT` or `DECLINE` works at any time, even mid-leave-application, to respond to an open emergency broadcast (see UC-08).
- Sending "availability" (part-time staff only) starts a separate flow — see UC-10.
- Sending "calendar" shows a read-only month grid of the sender's own submitted availability.

---

## UC-04: View Profile (Staff)

**Actor:** Staff
**Trigger:** User clicks the "Profile" tab.

**Main Flow:**
1. System displays the employee card: initials avatar, full name, role, assigned station, employee ID, and Active badge.
2. System shows an information banner: "Profile updates require HR approval."
3. System shows the Employee Information grid: Employee ID, Full Name, Email Address, Phone Number, Role, Assigned Station, Emergency Contact.

**Edge Cases:**
- All fields are read-only; no inline editing is available.
- **Known gap:** this tab currently renders a fixed demo profile (`MOCK_STAFF`), not the actual logged-in account's data — the authenticated identity (from `GET /api/auth/me`) is correctly used for login/logout and password change, but hasn't yet been wired into the profile display fields shown here.

---

## UC-05: Change Password (Staff)

**Actor:** Staff
**Trigger:** User navigates to the "Settings" tab.

> An earlier version of this use case described this as implemented while
> the actual code only had a client-side stub that checked a hardcoded
> password. This has since been built for real against the `users`
> collection (bcrypt-hashed), documented here as it now actually behaves.

**Main Flow:**
1. System displays the Change Password form with three fields: Current Password, New Password, Confirm New Password.
2. User fills in all three fields and clicks **Save Changes**.
3. Frontend calls `PUT /api/auth/password` with the current and new password.
4. Backend verifies the current password against the stored hash, checks the new password is at least 8 characters, hashes and saves the new password.
5. System displays "Password updated successfully!"

**Edge Cases:**
- Any field empty → "All fields are required." (client-side, before the API call)
- New Password and Confirm New Password don't match → "Passwords do not match." (client-side)
- New password under 8 characters → "Password must be at least 8 characters." (checked both client- and server-side)
- Current password incorrect → server returns `401`, form shows "Incorrect current password."
- There is currently no equivalent Settings/password screen in the Director portal — only staff accounts can change their password through the UI.

---

## UC-06: Sign Out

**Actor:** Director or Staff
**Trigger:** User clicks their name or avatar in the top-right corner of the portal.

**Main Flow:**
1. System displays a small dropdown containing a **Sign Out** button.
2. User clicks **Sign Out**.
3. Frontend clears the stored token and returns to the login screen. (The JWT itself is stateless and not server-side-revoked — it simply becomes unused client-side and would otherwise still be valid until its 8-hour expiry if somehow replayed.)

**Edge Cases:**
- If the dropdown is open and the user clicks elsewhere, it closes without signing out.

---

## UC-07: Review & Decide on Leave Requests (Director)

**Actor:** Operations Director
**Trigger:** User opens the "Leave & Emergency" tab.

**Main Flow:**
1. System lists every submitted leave request (`GET /api/leave`) with reference ID, name, role, ambulance, leave type, date(s), document status, submission time, and current status.
2. Director searches/filters the list by any visible field.
3. For a `pending` request, Director clicks **Approve** → `POST /api/leave/approve/:id` → applicant is notified via WhatsApp.
4. Alternatively, Director clicks **Reject**, enters a reason, confirms → `POST /api/leave/reject/:id` → applicant is notified via WhatsApp with the reason; any of their in-progress bot sessions is archived.
5. Director can archive (soft-delete) any request via **Delete** → `DELETE /api/leave/:id` — hidden from the default list but never physically removed, since these are HR/medical records; `?includeArchived=true` still shows it.
6. Before deciding, Director can open **Leave Impact** on a pending request (`GET /api/leave/:id/impact`) to see coverage before/after and a ranked list of replacement candidates, plus a deterministic Approve/Reject recommendation — nothing here is persisted, it's recomputed fresh each time.
7. Director can select multiple pending requests and **Bulk Approve**/**Bulk Reject** them in one action (`POST /api/leave/bulk-approve` / `bulk-reject`) — each record still runs the exact same per-record logic and WhatsApp notification as the single-request flow.
8. For an approved request, Director marks its replacement coverage as arranged via **Mark Coverage Arranged** (`POST /api/leave/:id/coverage`) — a deliberate manual confirmation, separate from whatever automatic roster sync already ran on approval.
9. Staff can also submit leave directly from the web portal (not just WhatsApp) via `POST /api/leave` — same validation rules (no overlap, must have a shift on those dates, 3-day notice for Annual Leave, leave-type limits) as the bot flow.

**Edge Cases:**
- Approving/rejecting a request that's no longer `pending` (already decided) → `400 Already approved` / `Already rejected`.
- Acting on a request `id` that doesn't exist (e.g. already deleted in another tab) → `404 Not found`.
- Director also sees a **Low-Balance Alerts** list (`GET /api/leave/low-balance-alerts`) — every staff member at or under the Annual Leave low-balance threshold for the year.

---

## UC-08: Broadcast an Emergency Shift Replacement (Director)

**Actor:** Operations Director
**Trigger:** A shift needs urgent coverage (e.g. a staff member's leave was approved with no replacement yet assigned).

**Main Flow:**
1. Director fills in date, start/end time, ambulance, and optionally a required role, then submits.
2. Backend finds every staff member matching the role filter who isn't already scheduled that day, and messages each of them on WhatsApp: reply `ACCEPT` or `DECLINE`.
3. First staff member to reply `ACCEPT` is assigned: a new `Shift` is created for them, every other candidate is told the shift was filled, and the Director is notified.
4. A staff member who replies `DECLINE` is marked unavailable for that broadcast (doesn't block others from accepting).
5. Director's "Emergency Replacement" list updates live (via Socket.IO) showing each candidate's response status (sent/accepted/declined) without needing a manual refresh.
6. If nobody accepts within 10 minutes, the broadcast auto-expires and the Director is notified to assign manually.

**Edge Cases:**
- No staff match the role filter, or everyone matching is already scheduled that day → `400 No eligible staff found`.
- Two staff reply `ACCEPT` within moments of each other → only the first to be processed wins (broadcast status flips to `filled` on the first accept, so the second acceptor's lookup for an *open* broadcast finds none and gets "no open emergency shift for you").
- Director can delete a broadcast record entirely via **Delete**.

---

## UC-09: Manage Staff Directory (Director)

**Actor:** Operations Director
**Trigger:** User opens the "Employee Database" tab.

**Main Flow:**
1. System lists every staff member (`GET /api/staff`) with ID, name, role, WhatsApp number, and a summary of their weekly shift pattern.
2. Director adds a new staff member (name, WhatsApp number, role) via the form at the top → `POST /api/staff`.
3. Director clicks **Edit** on any row to update name/phone/role → `PUT /api/staff/:id`.
4. Director clicks **Set Pattern** to open the weekly-pattern editor — toggling each day on/off and setting start/end time and ambulance — → `PUT /api/staff/:id/pattern`. This pattern is what the backend automatically projects onto real dates every week (see the Problem Statement's "auto-roster" goal).
5. Director clicks **Delete** to remove a staff member entirely → `DELETE /api/staff/:id`.

**Edge Cases:**
- Adding a staff member without name/phone/role → `400`, required-field error.
- Editing/deleting an `id` that no longer exists → `404 Staff not found`.

---

## UC-10: Submit Availability (Part-Time Staff, WhatsApp Bot)

**Actor:** Part-time Staff
**Trigger:** User sends "availability" to the EFAR Operations Bot on WhatsApp.

**Main Flow:**
1. If a WhatsApp Flow is configured (`AVAILABILITY_FLOW_ID` env var set), the bot sends an interactive message containing a **Flow** button, which opens Meta's native calendar picker — an in-chat form the user fills without typing anything. The exchange with the backend is end-to-end encrypted (see `POST /webhook/flows`, `flowCryptoService.js`).
2. If no Flow is configured, the bot falls back to a text-based date-strip prompt: it lists the current month's remaining days and the user types the ones they can work, comma-separated (e.g. "12,13,17,20").
3. Either way, the submission is saved as a `pending` `Availability` record and the Director is notified.
4. The system also nudges every part-time staff member automatically once a week if they haven't yet submitted availability for the upcoming period.
5. Director reviews pending submissions and clicks **Approve** (`POST /api/availability/approve/:id`) or **Reject** with a reason (`POST /api/availability/reject/:id`) — the staff member is notified via WhatsApp either way.

**Edge Cases / Alternative Flows:**
- Sending "calendar" instead shows a read-only month grid of the sender's own already-submitted availability (approved/pending/rejected, colour-coded) — it doesn't start a new submission.
- If the Flow's private key isn't configured correctly, `POST /webhook/flows` returns an encrypted error response rather than a plain `500`, and the bot falls back to the text prompt on the next "availability" message.
- A submission overlapping a date the staff member is already rostered to work is still accepted — availability describes when a part-timer *can* work, not a request to change an existing assignment.

---

## UC-11: Manage the Monthly Schedule / Auto-Rota (Director)

**Actor:** Operations Director
**Trigger:** User opens the "Monthly Schedule" tab.

**Main Flow:**
1. Director picks a year/month and clicks **Generate** (`POST /api/rota/generate`) — the system produces a DRAFT day-by-day grid of 9 ambulance slots (`D1`-`D9`, `D9` standby) for both Drivers and Paramedics, automatically applying already-approved leave. Regenerating a month replaces its draft and un-publishes it if it was live.
2. Director reviews the grid; each ambulance's crew (paired Driver + Paramedic) is shown per day, with **Working / Off / Public Holiday / Leave** cell states.
3. Director clicks a cell to cycle its value (`PUT /api/rota/cell`), or reassigns who fills a slot for the whole month (`PUT /api/rota/slot`), or adds a single-day one-off shift on top of the normal holder without touching any other day (`PUT /api/rota/shift`) — any of these knocks a published month back to draft.
4. If a slot is genuinely short-staffed that day (no cover assigned), the calendar shows a dash ("—") rather than silently displaying nobody, so an uncovered gap is never confused with a normal rest day; once a Director resolves it with a replacement, that cover's name appears instead.
5. Before publishing, Director runs **Validate** (`GET /api/rota/validate`) — the Constraint Validation Engine checks driver/paramedic assignment completeness, leave conflicts, duplicate shifts, weekly hour limits, and ambulance availability.
6. Director clicks **Publish** (`POST /api/rota/publish`) — blocked with a `409` unless every check passes, or the Director explicitly overrides with `force: true` (the override itself is recorded in the Decision Log). Only a published month is visible to staff via `GET /api/rota/my`.
7. If a published month later needs correcting privately before staff should see the fix, Director can **Unpublish** it first (`POST /api/rota/unpublish`).
8. Director can view real per-staff worked hours for the month (`GET /api/rota/hours` — credits whoever actually covered a slot, not just its nominal holder), download the month as CSV, or ask a free-text question about the schedule via an optional AI query (`POST /api/rota/query-ai`, unavailable if no AI key is configured).
9. Director can configure the weekend rest-day policy (`GET`/`PUT /api/rota/rest-policy`) — which surrounding weekdays a weekend-working crew gets off — effective from a chosen future month onward; already-generated months aren't retroactively rewritten.

**Edge Cases / Alternative Flows:**
- The banner at the top of the tab turns red (from its normal state) whenever the published schedule for the shown month has open conflicts, and states the count — it isn't a generic "always green when published" indicator.
- Clicking **Scan for Conflicts** re-runs detection immediately (also happens automatically every 15 minutes and after any schedule-changing action) and shows a toast — coloured red if any conflict is still open afterward, not just if this specific scan found something new.
- A slow day that legitimately doesn't need all 9 ambulances running shows those ambulances as "not scheduled," distinct from a partial crew (one role missing) which is flagged as an actual Understaffed Crew gap.

---

## UC-12: Detect and Resolve Scheduling Conflicts (Director)

**Actor:** Operations Director
**Trigger:** User opens the "Conflict Detection" tab (the Conflict Intelligence Center), or a conflict is auto-detected by the periodic background scan.

**Main Flow:**
1. System continuously scans both the weekly-pattern `Shift` collection and the current Monthly Schedule for four hazard types — **Double Booking**, **Missing Staff**, **Understaffed Crew**, **Overtime Breach** — every 15 minutes and immediately after any schedule-changing action. Scanning is idempotent: it never duplicates an already-open conflict or reopens one already resolved by a schedule-changing action.
2. Director sees KPI tiles (active/critical conflict counts, resolved-today, average resolution time, upcoming high-risk shifts, SLA breaches — `GET /api/conflicts/kpis`) and a table of every conflict with its type, severity, status, priority rank, root cause, and SLA aging state.
3. Director opens a conflict's detail drawer to see **Smart Recommendations** — ranked replacement candidates by real availability, weekly hours, rest since last shift, and past emergency-broadcast responses (`GET /api/conflicts/:id/recommendations`). Each candidate has an info icon opening a popover with their role, employment type, phone, availability, hours this week, and suitability score.
4. For an Overtime Breach conflict spanning multiple worked days that week, Director first picks **which day** to reassign from a dropdown (`meta.workedDays`) before applying a recommendation — the resolution targets that specific day's shift, not just the latest one.
5. Director clicks a resolution action appropriate to the conflict's type (**Assign Replacement**, **Swap Staff**, **Auto-Resolve**, **Broadcast Shift**, **Ignore**, etc. — `GET /api/conflicts/:id/actions` lists which apply) → `POST /api/conflicts/:id/resolve` — this reassigns/cancels the real underlying Shift or Roster record (not just a status flip), logs a permanent `ConflictHistory` entry, and shows the measurable outcome (readiness/coverage before→after, related conflicts cleared) in the confirmation toast.
6. Director can check **Resolution Precedents** (`GET /api/conflicts/:id/precedents`) — how the same staff member/conflict type was resolved the last few times — before deciding.
7. Director can also log a conflict manually (for a real issue the automated scan hasn't caught, or won't) via a form whose staff picker is backed by real schedule/leave data (`GET /api/conflicts/staff-availability`), not free text.
8. Director reviews the permanent audit trail (`GET /api/conflicts/history`) — every resolved conflict, independent of the live conflict list, backfilled for any conflict resolved before this logging existed.

**Edge Cases / Alternative Flows:**
- Only the specific button/candidate the Director actually clicked shows a "working" (greyed-out) state while a resolution is in flight — other buttons/candidates in the same drawer stay clickable.
- An Understaffed Crew conflict that's genuinely still short-staffed (no cover assigned yet) is never mislabeled as "covered by" a substitute in either the conflict's own text or the Monthly Schedule calendar — see UC-11's dash behavior. Once a real replacement is assigned, the underlying roster gap closes and the conflict itself no longer reopens on the next scan, even though it's still visible for audit.
- Choosing **Ignore** or **Override** is a deliberate, permanent decision — the next scan won't silently reopen a conflict resolved this way just because the underlying condition (e.g. still understaffed) hasn't technically changed.
- A resolved conflict whose underlying condition genuinely recurs later (e.g. the same staff member breaches weekly hours again after new shifts stack up) does reopen — this is treated as a new occurrence of a real problem, not a stale reopening bug.
