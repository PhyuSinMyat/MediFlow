# API Documentation — EFAR Backend

**Base URL (local):** `http://localhost:3001`
**Source:** `backend/src/index.js`

This replaces an earlier draft that documented endpoints which were never
implemented (`/api/auth/password`, `/api/employee/me`, `/api/schedule/:employeeId`,
`/api/leave/my`, `POST /api/leave`). The endpoints below are the ones that
actually exist in the running backend.

## Authentication

All `/api/*` and `/debug/*` routes require a valid JSON Web Token, **except**
`POST /api/auth/login`. Pass it as a bearer token:

```
Authorization: Bearer <token>
```

Tokens are issued by `/api/auth/login`, signed with `JWT_SECRET`, and expire
after 8 hours. Requests without a valid token receive `401 Unauthorized` and
never reach the route handler (enforced by `requireAuth` middleware in
`backend/src/middleware/auth.js`).

`GET /webhook`, `POST /webhook`, `GET /healthz`, and `GET /` are intentionally
public — the WhatsApp webhook must be reachable by Meta without a token, and
`/healthz` is a public monitoring endpoint.

---

### `POST /api/auth/login`
Authenticate and receive a JWT.

**Request:**
```json
{ "email": "director@efar.com.sg", "password": "director123" }
```

**Response `200`:**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "user": {
    "id": "6a47643429d03e7cbd4d02a0",
    "email": "director@efar.com.sg",
    "name": "Operations Director",
    "portal": "director",
    "role": null,
    "staffId": null
  }
}
```

**Errors:**
| Status | Body | Cause |
|--------|------|-------|
| `400` | `{ "error": "email and password are required" }` | Missing field |
| `401` | `{ "error": "Invalid email or password" }` | No matching user, or wrong password |

---

### `GET /api/auth/me` 🔒
Returns the decoded token payload for the current session — used by the
frontend on page load to restore a session from a stored token.

**Response `200`:**
```json
{ "user": { "sub": "...", "email": "...", "name": "...", "portal": "director", "role": null, "staffId": null, "iat": 173..., "exp": 173... } }
```
**Errors:** `401` if the token is missing, invalid, or expired.

---

### `PUT /api/auth/password` 🔒
Changes the current user's own password.

**Request:** `{ "currentPassword": "director123", "newPassword": "newpassword1" }` (`newPassword` min 8 characters)
**Errors:** `400` (missing field, `newPassword` too short, or `currentPassword` wrong).

---

## Leave Requests

### `GET /api/leave` 🔒
All leave requests. **Response `200`:** array of leave request objects (see `database-schema.md`).

### `GET /api/leave/pending` 🔒
Only requests with `status: "pending"`. Same shape as above, filtered.

### `POST /api/leave/approve/:id` 🔒
Approves a pending request; notifies the applicant via WhatsApp.

**Response `200`:** `{ "message": "Approved. Staff notified.", "record": { ...updated leave request... } }`

**Errors:**
| Status | Body | Cause |
|--------|------|-------|
| `404` | `{ "error": "Not found" }` | No leave request with that `id` |
| `400` | `{ "error": "Already approved" }` (or `rejected`) | Request isn't `pending` |

### `POST /api/leave/reject/:id` 🔒
Rejects a pending request and archives any of the applicant's in-progress
bot session; notifies them via WhatsApp with the reason.

**Request:** `{ "reason": "Insufficient staffing on that date." }` (optional — defaults to `"No reason provided."`)

**Response `200`:** `{ "message": "Rejected. Staff notified.", "record": { ... } }`
**Errors:** same `404`/`400` shape as approve.

### `POST /api/leave` (any authenticated staff)
Web-portal counterpart to the WhatsApp bot's leave flow. Identity (name/role/phone) comes from the logged-in account's own Staff record, never from user input.

**Request:** `{ "leaveDates": "10 Jul 2026", "ambulance": "AMB-01", "leaveType": "Annual Leave", "mcDocumentBase64": null, "mcDocumentMimeType": null }` (`mcDocumentBase64`/`mimeType` required if the leave type's `requiresDocument` is true)
**Response `200`:** `{ "message": "Leave request submitted.", "record": { ... }, "warning": "..." }` (`warning` present only if close to a leave-type limit)
**Errors:** `403` (no staff record linked), `400` (missing/invalid field, invalid leave type, overlapping request, no shift on those dates, Annual Leave submitted with less than 3 days' notice, or over the leave type's limit).

### `GET /api/leave/low-balance-alerts?year=` 🔒 (director-only)
Every staff member at/under the Annual Leave low-balance threshold for the given year (defaults to current year).

### `GET /api/leave/:id/impact` 🔒 (director-only)
Leave Decision Support — coverage before/after, a deterministic Approve/Reject recommendation, and ranked replacement candidates, computed fresh on every call (nothing persisted). See `computeLeaveImpact` in `leaveImpactService.js`.

### `POST /api/leave/bulk-approve` 🔒 (director-only)
Approves multiple pending requests in one call, running the exact same per-record logic (and side effects) as the single-request endpoint, sequentially.

**Request:** `{ "ids": ["LR-1", "LR-2"] }`
**Response `200`:** `{ "message": "2 approved.", "approved": ["LR-1","LR-2"], "failed": [] }` (each failed id comes with its own `{ id, error }`)

### `POST /api/leave/bulk-reject` 🔒 (director-only)
Same pattern as bulk-approve, with a shared `reason`.

**Request:** `{ "ids": ["LR-1"], "reason": "..." }` (`reason` optional — defaults to `"No reason provided."`)

### `POST /api/leave/:id/coverage` 🔒 (director-only)
Marks an approved request's replacement coverage as explicitly confirmed by the Director — a manual, deliberate action, not auto-derived from the roster sync that already runs on approval.

**Response `200`:** `{ "message": "Coverage marked as arranged.", "record": { ... } }`
**Errors:** `404` `{ "error": "Not found" }`, or `400` if the request isn't `approved` yet or coverage is already arranged.

### `DELETE /api/leave/:id` 🔒
**Soft-deletes** (archives) the record — never physically removed, since these are HR/medical records. `GET /api/leave` excludes archived records by default; pass `?includeArchived=true` to see them.

**Response `200`:** `{ "message": "Leave request archived.", "record": { ..., "archived": true, "archivedAt": "..." } }`
**Errors:** `404` `{ "error": "Not found" }`.

---

## Availability (Part-Time Staff) 🔒 (director-only)

A part-timer's submitted "days I can work," approval-gated the same way `LeaveRequest` is. Created either by the WhatsApp `availability` bot command or its WhatsApp Flow calendar picker (see `POST /webhook/flows` below) — never directly by this REST API.

### `GET /api/availability`
Pending submissions only by default; `?includeDecided=true` to include already-approved/rejected ones.

### `GET /api/availability/pending`
Same as above without the query param — always pending-only.

### `POST /api/availability/approve/:id`
Marks a submission approved, notifies the staff member via WhatsApp, and logs the decision.

### `POST /api/availability/reject/:id`
**Request:** `{ "reason": "..." }` (optional — defaults to `"No reason provided."`)

---

## Staff Directory

### `GET /api/staff` 🔒
All staff. **Response `200`:** array of staff objects.

### `GET /api/staff/:id` 🔒
One staff member. **Errors:** `404` `{ "error": "Staff not found" }`.

### `POST /api/staff` 🔒
Creates a staff member.

**Request:** `{ "name": "Sarah Lim", "phone": "6591234567", "role": "EMT", "pattern": null }` (`pattern` optional)
**Response `200`:** the created staff object (server-generated `id`, e.g. `S-1783062180357`).
**Errors:** `400` `{ "error": "name, phone, and role are required" }`.

### `PUT /api/staff/:id` 🔒
Updates a staff member's name/phone/role.

**Request:** `{ "name": "Sarah Lim", "phone": "6591234567", "role": "Driver" }` (all required)
**Response `200`:** the updated staff object.
**Errors:** `400` (missing field) or `404` `{ "error": "Staff not found" }`.

### `PUT /api/staff/:id/pattern` 🔒
Sets a staff member's recurring weekly shift template (see `database-schema.md` for the `pattern` shape).

**Request:** `{ "pattern": { "mon": {"start":"08:00","end":"18:00","ambulance":"AMB-01"}, "tue": null, ... } }`
**Errors:** `400` `{ "error": "pattern object is required" }` or `404` `{ "error": "Staff not found" }`.

### `DELETE /api/staff/:id` 🔒
**Response `200`:** `{ "message": "Staff member deleted." }`. **Errors:** `404` `{ "error": "Staff not found" }`.

---

## Shifts

Shifts are normally auto-generated from each staff member's `pattern` (see
`POST /api/schedule/run-weekly-release`) — the endpoints below exist for
direct inspection/correction.

### `GET /api/shifts` 🔒
All shifts. **Response `200`:** array of shift objects.

### `PUT /api/shifts/:id` 🔒
Partial update — send only the fields you want to change.

**Request:** `{ "ambulance": "AMB-02" }`
**Errors:** `404` `{ "error": "Shift not found" }`.

### `DELETE /api/shifts/:id` 🔒
**Response `200`:** `{ "message": "Shift deleted." }`. **Errors:** `404` `{ "error": "Shift not found" }`.

---

## Emergency Broadcasts

### `GET /api/emergency` 🔒
All broadcasts, each with its per-candidate `responses`.

### `POST /api/emergency/broadcast` 🔒
Broadcasts an urgent open shift to every eligible staff member (matching
`role`, and not already scheduled that day) via WhatsApp. Staff reply
`ACCEPT`/`DECLINE` directly on WhatsApp — see `use-cases.md`. The broadcast
auto-expires after 10 minutes if nobody accepts.

**Request:** `{ "date": "2026-08-01", "start": "08:00", "end": "20:00", "ambulance": "AMB-02", "role": "Paramedic" }` (`role` optional — omit for "any role")
**Response `200`:** `{ "message": "Broadcast sent to 3 eligible staff.", "broadcast": { ... } }`
**Errors:**
| Status | Body | Cause |
|--------|------|-------|
| `400` | `{ "error": "date, start, end, and ambulance are required" }` | Missing field |
| `400` | `{ "error": "No eligible staff found — everyone matching that role is already scheduled that day." }` | No candidates |

### `DELETE /api/emergency/:id` 🔒
**Response `200`:** `{ "message": "Broadcast deleted." }`. **Errors:** `404` `{ "error": "Not found" }`.

---

## Monthly Schedule (Rota)

Director-only, except `GET /api/rota/my`. The Monthly Schedule ("Roster") is
a separate document per `(year, month, role)` — one for Drivers, one for
Paramedics — each holding a day-by-day grid of 9 ambulance slots (`D1`-`D9`,
`D9` is the standby seat) plus a `slotMap` (which staff member normally
fills each slot) and per-date `subs` overrides.

### `POST /api/rota/generate` 🔒
Generates fresh DRAFT rotas for Drivers **and** Paramedics for the given
month, applying approved leave. Regenerating replaces and un-publishes.

**Request:** `{ "year": 2026, "month": 7 }`
**Response `200`:** `{ "driver": { ... }, "paramedic": { ... } }`

### `GET /api/rota?year=&month=&role=` 🔒
The saved rota (draft or published) for one role. **Errors:** `404` if none generated yet.

### `GET /api/rota/rest-policy?year=&month=` 🔒
The weekend rest-day policy (which surrounding weekdays a weekend-working crew gets off): full change history, plus which entry actually governs the given month (defaults to current month).

**Response `200`:** `{ "history": [...], "applicable": { "effectiveFrom": "2026-06", "offsets": [-2, -1], "setBy": "..." }, "nextEditableMonth": "2026-09" }`

### `PUT /api/rota/rest-policy` 🔒
Sets the policy from a given month onward. Doesn't retroactively rewrite already-generated months — regenerate the affected month(s) to apply it.

**Request:** `{ "effectiveFrom": "2026-09", "offsets": [-2, -1] }`
**Errors:** `400` on an invalid `effectiveFrom`/`offsets`.

### `GET /api/rota/holidays?year=&month=&refresh=` 🔒
Public holidays used by the auto-rota generator, fetched from a live source and cached per year. `refresh=1` forces a re-fetch; `month` narrows the response to one month.

**Response `200`:** `{ "year": 2026, "holidays": [{ "date": "2026-08-09", "name": "National Day" }, ...] }`

### `PUT /api/rota/restore` 🔒
Discards in-progress edits by overwriting a role's month with a roster/slotMap snapshot the client captured when it entered edit mode.

**Request:** `{ "year": 2026, "month": 7, "role": "Driver", "roster": [...], "slotMap": {...}, "status": "draft" }`

### `GET /api/rota/validate?year=&month=` 🔒
Constraint Validation Engine — read-only pre-publish check (driver/paramedic assigned, leave respected, no duplicate shifts, weekly hours, certification match, ambulance operational). Also the actual gate `POST /api/rota/publish` runs, so the two can never disagree.

**Response `200`:** `{ "readyToPublish": false, "checks": [{ "id": "weeklyHoursWithinLimit", "label": "...", "pass": false, "details": [...] }, ...] }`

### `GET /api/rota/hours?year=&month=` 🔒
Real per-staff hours for the month across both the Roster and the Shift
collection — credits whoever *actually* worked a slot (the nominal
`slotMap` holder, or a `subs` cover instead/in addition), not just the
nominal holder regardless of real coverage.

**Response `200`:** array of `{ staffId, name, role, rosterDays, rosterExtraDays, rosterHours, shiftCount, shiftHours, totalHours }`, sorted by `totalHours` descending.

### `PUT /api/rota/cell` 🔒
Cycles one day's value for one slot: `W` (Working) / `""` (Off) / `PH` / `L` (Leave). Knocks a published rota back to draft.

**Request:** `{ "year": 2026, "month": 7, "role": "Driver", "date": "2026-07-13", "slot": "D1", "value": "L" }`
**Errors:** `400` invalid value/slot, or `{ "error": "No rota generated for that month" }`.

### `PUT /api/rota/slot` 🔒
Reassigns which staff member fills a slot for the **whole month**. Deliberately allows picking someone of a different role, or already holding another slot — the latter is caught by Conflict Detection's Double Booking check as a safety net; a role mismatch has no automatic detection and is not blocked here either.

**Request:** `{ "year": 2026, "month": 7, "role": "Driver", "slot": "D2", "staffId": "S-012" }`

### `PUT /api/rota/shift` 🔒
Adds a one-off shift for a **single date only** — additive, doesn't touch the slot's normal `slotMap` holder or any other day. This is how a deliberate (or accidental) same-day double-booking gets created for testing/real use.

**Request:** `{ "year": 2026, "month": 7, "role": "Driver", "date": "2026-07-13", "slot": "D4", "staffId": "S-001" }`

### `PUT /api/rota/shift/clear` 🔒
Removes a one-off override added by the endpoint above.

**Request:** `{ "year": 2026, "month": 7, "role": "Driver", "date": "2026-07-13", "slot": "D4" }`

### `POST /api/rota/publish` 🔒
Publishes both roles' rotas for the month together — only published rotas are visible via `GET /api/rota/my`. Blocked by `GET /api/rota/validate` unless every check passes, or the Director explicitly overrides with `force: true` (still logged as an override).

**Request:** `{ "year": 2026, "month": 7, "force": false }`
**Errors:** `409` `{ "error": "Schedule validation failed...", "validation": { ... } }` if blocked and not forced.

### `POST /api/rota/unpublish` 🔒
Pulls a published month back to draft, hiding it from staff again.

**Request:** `{ "year": 2026, "month": 7 }`

### `GET /api/rota/my?year=&month=` (any authenticated staff)
The logged-in staff member's own month, from the **published** rota only. **Errors:** `403` if not yet published, or no staff record linked to the account.

### `GET /api/rota/csv?year=&month=&role=` 🔒
Downloads the rota as CSV.

### `POST /api/rota/query-ai` 🔒
Asks OpenRouter a free-text question about the given month's rota (e.g. "who's working the most nights?"). Unavailable (returns an error) if `OPENROUTER_API_KEY` isn't set.

**Request:** `{ "year": 2026, "month": 7, "role": "Driver", "question": "..." }`

---

## Conflict Detection

Director-only. Every conflict has a `type` (`Double Booking`, `Overtime
Breach`, `Understaffed Crew`, `Missing Staff` — auto-detected; a manually-logged
conflict can carry any free-text type), `severity` (`High`/`Medium`/`Low`),
and `status` (`open`/`resolved`).
Auto-detected conflicts carry a structured `meta` pointing back at the real
Shift/Roster record they came from — manually-logged ones don't.

### `GET /api/conflicts` 🔒
All conflicts (open and resolved), each enriched with `staffType`, `priorityRank` (Smart Prioritisation — lower is more urgent), `insight` (`{ rootCause, operationalImpact }`), and `sla` (aging/breach status) — computed fresh on every call, not stored on the document.

### `GET /api/conflicts/kpis` 🔒
Executive summary tiles for the Conflict Intelligence Center.

**Response `200`:** `{ "activeConflicts": 12, "criticalConflicts": 4, "resolvedToday": 2, "avgResolutionMinutes": 37, "upcomingHighRiskShifts": 5, "slaBreaches": 3, "windowDays": 30 }` (`avgResolutionMinutes` is `null`, not `0`, when nothing resolved in the 30-day window)

### `GET /api/conflicts/recurring-risks` 🔒
Staff/conflict-type combinations that recurred 3+ times in the last 30 days — surfaces a chronic pattern (e.g. the same driver hitting Overtime Breach every week) rather than only isolated incidents.

### `GET /api/conflicts/staff-availability?date=` 🔒
Every staff member's real availability on a given date, from the Monthly Schedule + approved leave. Backs the "Log a Conflict Manually" dialog's staff picker.
**Errors:** `400` `{ "error": "date is required" }`.

### `POST /api/conflicts/scan` 🔒
Scans both hazard sources — the weekly-pattern `Shift` collection and the
given/current month's Monthly Schedule — for all 5 conflict types.
Idempotent: never duplicates an open conflict or reopens a resolved one.
Also runs automatically every 15 minutes, and immediately after any
schedule-changing action (cell edit, slot/shift reassignment, leave
approval, role/pattern change).

**Request:** `{ "year": 2026, "month": 7 }` (optional — defaults to current month)
**Response `200`:** `{ "message": "Scan complete — 3 new conflict(s) found (...); 17 conflict(s) still open (737 record(s) scanned).", "scanned": 737, "newConflicts": 3, "cleared": 0, "openTotal": 17 }` (`cleared` counts stale conflicts auto-cleared because the schedule changed since they were detected)

### `POST /api/conflicts` 🔒
Manually logs a conflict (no `meta` — see "Resolution Actions" below for what that means for resolving it).

**Request:** `{ "type": "Understaffed Crew", "staff": "AMB-01 crew", "ambulance": "AMB-01", "shift1": "...", "shift2": "...", "date": "2026-07-11", "severity": "Medium" }`

### `PUT /api/conflicts/:id` 🔒
Plain field/status editor — manual edits, or reopening (`{ "status": "open" }`). Does **not** touch the schedule; use `POST /:id/resolve` for that. Setting `status: "resolved"` here logs a "manual_edit" history entry with no schedule change.

### `GET /api/conflicts/:id/actions` 🔒
Which resolution buttons this conflict's type supports.

**Response `200`:** `{ "actions": ["auto_resolve", "assign_replacement", "swap_staff", "ignore", "view_details"] }` (varies by type)

### `GET /api/conflicts/:id/recommendations` 🔒
Smart Recommendation Engine — ranks candidate staff to fill whatever shift/slot this conflict is about, by availability, role match, real weekly hours (roster + shift, lower favoured), rest since their last shift, and past emergency-broadcast responses.

**Response `200`:** array of `{ staffId, name, role, phone, employmentType, score, available, weeklyHours, restHours, emergencyHistory }`, sorted by `score` descending. Includes near-miss (currently unavailable) candidates too, so the Director sees why each is blocked instead of an empty list — the resolver's own auto-assign path re-ranks separately and only ever picks a genuinely available person. Empty array if the conflict has no actionable `meta`.

### `GET /api/conflicts/:id/precedents` 🔒
Resolution Precedent — how the same (staff, type) pair was resolved the last few times, from `ConflictHistory`.

### `POST /api/conflicts/recommendations/summary` 🔒
Batch top-1 Smart Recommendation per conflict, keyed by conflict id — powers the conflict table's CSV export "Recommendation" column.

**Request:** `{ "ids": ["C-1", "C-2"] }`
**Response `200`:** `{ "C-1": { "name": "Reza Malik", "score": 87 }, "C-2": null }` (`null` when the conflict has no actionable role in `meta`)

### `POST /api/conflicts/:id/resolve` 🔒
Runs the real resolution action for this conflict — reassigns/cancels the
underlying Shift or Roster record, logs a `ConflictHistory` entry, and
marks the conflict resolved. Action names vary by type (see `:id/actions`);
`assign_replacement`/`swap_staff`/`assign_candidate`/`manual_assignment`/
`replace`/`manual_assign` require `staffId`; `auto_resolve`/`auto_balance`/
`ignore`/`override`/`broadcast_shift` don't. For an Overtime Breach conflict
with more than one worked day in `meta.workedDays`, an optional `date`
picks which day to reassign — omitted, it falls back to the most recent one.

**Request:** `{ "action": "assign_replacement", "staffId": "S-005", "date": "2026-07-13" }` (`date` optional)
**Response `200`:** the updated conflict + `{ "scheduleFixed": true, "message": "... — Readiness 62%→78%, Coverage 88%→100%, 2 fewer related open conflicts.", "outcome": { "readiness": { "before": 62, "after": 78, "delta": 16 }, "coverage": { ... }, "relatedConflicts": { ... } } }` (`outcome` is `null` for actions with no measurable before/after, e.g. `ignore`)
**Errors:** `400` if the action isn't valid for this conflict's type, or the underlying schedule record no longer exists.

### `GET /api/conflicts/history` 🔒
Permanent audit trail — every resolved conflict, independent of the live `Conflict` documents. Backfills any resolved conflict with no logged entry (e.g. resolved before this logging existed) so nothing is ever missing.

**Response `200`:** array of `{ conflictId, type, staff, detectedAt, resolvedAt, resolvedBy, originalAssignment, newAssignment, actionTaken }`.

### `DELETE /api/conflicts/:id` 🔒
**Response `200`:** `{ "message": "Conflict deleted." }`. **Errors:** `404` `{ "error": "Conflict not found" }`.

---

## Leave Types 🔒 (director-only, except `GET`)

The catalog of leave types staff can apply for (Annual Leave, Medical Leave,
etc.) — soft-deletable, and gated by `releaseStatus`/`enabledStatus` so a
Director can prepare a type as a draft before staff see it.

### `GET /api/leave-types`
Staff accounts only see types that are both `Released` and `Enabled`; the Director sees the full non-deleted catalog, including drafts and disabled ones.

### `GET /api/leave-types/:id`
**Errors:** `404` `{ "error": "Leave type not found" }`.

### `POST /api/leave-types`
**Request:** `{ "name": "Compassionate Leave", "description": "...", "maxDays": 3, "requiresDocument": false, "releaseStatus": "Draft", "enabledStatus": "Enabled" }` (`maxDays` omitted/null = unlimited)
**Errors:** `400` `{ "error": "A leave type with that name already exists." }`.

### `PUT /api/leave-types/:id`
Same body shape as create. A Draft→Released (or reverse) transition takes effect immediately — the very next `GET /api/leave-types` a staff member makes reflects it.

### `DELETE /api/leave-types/:id`
Soft-deletes (hides everywhere) and flips `enabledStatus` to `Disabled`. Never physically removed — existing `LeaveRequest.leaveType` values are plain string snapshots, unaffected either way.

---

## Dashboard Summary 🔒 (director-only)

### `GET /api/dashboard/summary`
Real-time Operations Dashboard tiles — attendance, ambulance coverage/utilisation, backup readiness, an overall "health score," a 7-day coverage trend, top open conflicts, and a strict on-duty/backup/leave/off-day partition of every staff member. Every number is computed fresh from Staff/Roster/LeaveRequest/Conflict on each call, nothing cached or stored.

**Response `200`:** `{ "date": "2026-08-01", "totalStaff": 25, "workingToday": 14, "attendanceRate": 56, "activeAmbulances": 6, "ambulanceFleetSize": 12, "ambulanceUtilisationPct": 58, "backupStaff": 4, "backupReadinessPct": 80, "scheduleCoveragePct": 61.4, "overtimeRiskCount": 2, "staffOnLeaveToday": 1, "pendingLeaveRequests": 3, "openConflicts": 12, "healthScore": 74, "healthBand": "Good", "healthSummary": "...", "weeklyTrend": [...], "ambulanceCoverage": [...], "topConflicts": [...], "workforceAvailability": [...] }`

---

## Decision Log 🔒 (director-only)

### `GET /api/decisions?type=&dateFrom=&dateTo=&employee=&staffType=&status=&page=&pageSize=`
Enterprise Decision History — a single cross-module, append-only audit feed spanning leave approvals, conflict resolutions, and schedule publish/generate actions (see `database-schema.md`'s `DECISION_LOG`). The only list endpoint in the app that's server-side paginated, since it has no natural bound. `employee` matches case-insensitively, as a substring.

**Response `200`:** `{ "data": [ { "id": "...", "decisionType": "conflict_resolved", "decidedBy": "...", ... } ], "total": 143, "page": 1, "pageSize": 25 }`

---

## Global Search 🔒 (director-only)

### `GET /api/search?q=`
Enterprise Global Workforce Search — a single query fanned out across Staff, Leave Requests, Conflicts, and Rosters.

---

## Scheduling & Debug

### `POST /api/schedule/run-weekly-release` 🔒
Projects every staff member's `pattern` onto next week's dates, creates any
missing `Shift` documents, and sends each staff member their week via
WhatsApp. Runs automatically every Sunday evening; this endpoint exists to
trigger it on demand for testing/demo.

**Response `200`:** `{ "message": "Weekly schedule auto-sent to 4 staff.", "weekStart": "2026-07-06", "notified": 4 }`
(returns `{ "message": "Already sent for this week.", ..., "notified": 0 }` if already run this week)

### `POST /api/debug/create-shift` 🔒
Manually creates one shift, bypassing the pattern system — used to demo
features that depend on real-world timing without waiting for it.

**Request:** `{ "staffId": "S-001", "date": "2026-08-01", "start": "08:00", "end": "18:00", "ambulance": "AMB-01" }`
**Errors:** `400` (missing field) or `404` `{ "error": "Staff not found" }`.

### `POST /api/debug/run-reminder-scan` 🔒
Manually runs the "send a reminder 2 hours before shift start" scan (normally runs every 5 minutes).
**Response `200`:** `{ "message": "Reminder scan complete.", "sent": 2 }`

### `POST /api/debug/emergency-accept` / `POST /api/debug/emergency-decline` 🔒
Simulates a staff member replying `ACCEPT`/`DECLINE` on WhatsApp, without needing a real WhatsApp message.
**Request:** `{ "phone": "6591234501" }`
**Errors:** `400` `{ "error": "phone is required" }`.

### `GET /debug/sessions` 🔒
Every phone number's **current** in-progress bot conversation, keyed by phone: `{ "6591234501": { "step": 2, "data": {...} } }`.

### `GET /debug/sessions/history` 🔒
The permanent archive of every past bot session (see `sessionhistories` in `database-schema.md`).

---

## Health & Meta Webhook (public, no token)

### `GET /healthz`
```json
{
  "ok": true, "verifyToken": true, "apiToken": true, "phoneId": true, "directorPhone": false,
  "activeSessions": 1, "archivedSessions": 2, "totalRequests": 4, "totalStaff": 7,
  "totalShifts": 17, "openEmergencies": 0
}
```

### `GET /webhook`
Meta's webhook verification handshake — checks `hub.verify_token` against `VERIFY_TOKEN`, echoes back `hub.challenge` on match. **Errors:** `403` (plain text) on mismatch.

### `POST /webhook`
Receives inbound WhatsApp messages/status updates from Meta. Always responds `200` immediately (Meta retries on non-200), then processes asynchronously — drives the leave-application bot conversation described in `use-cases.md`.

### `POST /webhook/flows`
Meta's WhatsApp Flow data-exchange endpoint — backs the "Set Availability" in-chat calendar picker. The request/response bodies are end-to-end encrypted per Meta's Flow Endpoint spec (RSA-OAEP key exchange + AES-128-GCM payload), decrypted/re-encrypted by `flowCryptoService.js`; the plaintext exchange itself is a small `{ action, screen, data }` state machine (`INIT` → render the calendar screen → `data_exchange` on submit → save an `Availability` record → completion screen). Configured via `WHATSAPP_FLOW_PRIVATE_KEY` (see `backend/scripts/generate-flow-keys.js`) — the endpoint returns an encrypted error response if the key isn't set up rather than a plain `500`.

---

## Error Code Summary

| Status | Meaning | When |
|--------|---------|------|
| `400` | Bad Request | Missing/invalid required field in the request body |
| `401` | Unauthorized | Missing/invalid/expired token on a protected route, or wrong login credentials |
| `404` | Not Found | No document exists with the given `id` |
| `500` | (uncaught) | Not explicitly handled — an unexpected server/DB error surfaces as Express's default 500 handler |
