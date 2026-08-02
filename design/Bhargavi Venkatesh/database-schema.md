# Database Schema — EFAR Backend

**Engine:** MongoDB (Atlas, cloud-hosted) via Mongoose ODM.
**Location in code:** `backend/src/models/*.js`. Loaded/connected in `backend/src/db.js`.

This replaces an earlier draft of this document that described a Postgres/SQL
schema (`employees`, `schedules`, `leave_requests` tables). That schema was
never implemented — the actual backend uses MongoDB, and the collections below
reflect the real, running code.

MongoDB is a document database, not relational, so there are no foreign-key
constraints enforced by the database itself. Relationships between
collections are modeled by storing the referenced document's `id` field
(a human-readable string like `S-001`, not MongoDB's internal `_id`), and
integrity is enforced in application code (e.g. `Staff.findOne({ id })`
before creating a `Shift` that references it).

---

## Collection: `users`

Login credentials for the web portal (Director and staff members who have
portal access). Deliberately separate from `staff` — the Operations Director
has no operational record (no phone, pattern, or shifts), so auth identity
and staff-directory identity are modeled independently and linked optionally.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `_id` | `ObjectId` | Primary key (auto) | Mongo-generated document ID |
| `email` | `String` | `required, unique, lowercase` | Login email |
| `passwordHash` | `String` | `required` | bcrypt hash (10 salt rounds) |
| `name` | `String` | `required` | Display name |
| `portal` | `String` | `required, enum: ["director","staff"]` | Which UI shell to show after login |
| `role` | `String` | nullable | `Paramedic` \| `Driver` \| `EMT` \| `null` (director has none) |
| `staffId` | `String` | nullable, references `staff.id` | Linked staff record, when `portal === "staff"` |

**Indexes:** unique index on `email` (login lookup).

---

## Collection: `staff`

The operational staff directory — every paramedic/driver/EMT who receives
WhatsApp messages (schedules, leave confirmations, emergency broadcasts).

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `_id` | `ObjectId` | Primary key (auto) | Mongo-generated document ID |
| `id` | `String` | `required, unique` | Human-readable ID (e.g. `S-001`) |
| `name` | `String` | `required` | Full name |
| `phone` | `String` | `required`, indexed | WhatsApp number, digits only (e.g. `6591234567`) |
| `role` | `String` | `required` | `Paramedic` \| `Driver` \| `EMT` |
| `pattern` | `Mixed` | nullable | Recurring weekly shift template — see below. Always `null` for part-timers |
| `employmentType` | `String` | default `"full-time"`, indexed | `full-time` \| `part-time`. Part-timers have no recurring `pattern` — their eligible days come from approved `availability` records instead |

`pattern` shape (not a fixed sub-schema, since any day can be `null`):
```json
{
  "mon": { "start": "08:00", "end": "18:00", "ambulance": "AMB-01" },
  "tue": null,
  "wed": { "start": "08:00", "end": "18:00", "ambulance": "AMB-01" },
  "thu": null, "fri": { "...": "..." }, "sat": null, "sun": null
}
```
The backend projects this template onto real calendar dates every week
(`runWeeklyScheduleRelease` in `index.js`) and writes the resulting `Shift`
documents automatically.

**Indexes:** unique index on `id`; index on `phone` (looked up on every
inbound WhatsApp message and every emergency accept/decline).

---

## Collection: `shifts`

One document per staff member per scheduled shift — auto-generated from
`staff.pattern`, or created directly when someone accepts an emergency
broadcast.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `_id` | `ObjectId` | Primary key (auto) | Mongo-generated document ID |
| `id` | `String` | `required, unique` | e.g. `SH-1783062180357-S-001-mon` |
| `staffId` | `String` | `required`, references `staff.id` | Assigned staff member |
| `date` | `String` | `required` | `YYYY-MM-DD` |
| `start` | `String` | `required` | `HH:MM` |
| `end` | `String` | `required` | `HH:MM` |
| `ambulance` | `String` | `required` | Ambulance unit, e.g. `AMB-01` |
| `status` | `String` | default `"scheduled"` | `scheduled` \| `cancelled` (set when a Double Booking's duplicate shift is auto-resolved) |
| `released` | `Boolean` | default `true` | Whether staff have been notified |
| `reminderSent` | `Boolean` | default `false` | Whether the 2-hour-before reminder has fired |

**Indexes:** unique index on `id`; compound index on `(staffId, date)` (used by
the double-booking guard and the weekly-release "does this shift already
exist" check); compound index on `(status, reminderSent)` (used by the
reminder scan, which runs every 5 minutes).

---

## Collection: `leaverequests`

Every leave application submitted through the WhatsApp bot, from submission
through approval/rejection.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `_id` | `ObjectId` | Primary key (auto) | Mongo-generated document ID |
| `id` | `String` | `required, unique` | e.g. `LR-1783062180357` |
| `phone` | `String` | `required`, indexed | Applicant's WhatsApp number |
| `fullName` | `String` | `required` | As entered in the bot flow |
| `role` | `String` | `required` | `Driver` \| `Paramedic` \| `EMT` |
| `leaveDates` | `String` | `required` | Free text, e.g. `10–12 Jul 2026`; validated to fall within 2026 |
| `ambulance` | `String` | `required` | Ambulance ID |
| `leaveType` | `String` | `required` | `Medical Leave` \| `Annual Leave` \| `Emergency Leave` \| `Unpaid Leave` |
| `mcDocument` | `String` | default `"N/A"` | `"[Document uploaded]"` or `"N/A"` (no file storage yet — see Known Gaps) |
| `status` | `String` | default `"pending"`, indexed | `pending` \| `approved` \| `rejected` |
| `submittedAt` | `Date` | default now | |
| `approvedAt` | `Date` | nullable | |
| `rejectedAt` | `Date` | nullable | |
| `reason` | `String` | nullable | Rejection reason, sent back to staff via WhatsApp |

**Indexes:** unique index on `id`; index on `phone` ("my applications" view
in the Paramedic/Driver portal); index on `status` (the pending-approvals
dashboard).

**Known gap:** `mcDocument` stores only a placeholder string, not an actual
file — there is no file-storage integration (e.g. Cloudinary/S3) yet. This is
a real gap against "leave requests carry an uploaded MC," not a doc error.

---

## Collection: `availabilities`

Part-timers' submitted "days I can work", collected via the WhatsApp *Set
Availability* Flow (a real interactive calendar-picker message, not typed
text — see `backend/src/data/availabilityFlow.json`). Gates whether a
part-timer is eligible for an emergency broadcast on a given date
(`emergencyService.js`'s `passesAvailabilityGate`) — full-timers are never
checked against this collection.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `_id` | `ObjectId` | Primary key (auto) | Mongo-generated document ID |
| `id` | `String` | `required, unique` | e.g. `AV-1783062180357` |
| `staffId` | `String` | `required`, indexed, references `staff.id` | |
| `phone` | `String` | `required`, indexed | Submitter's WhatsApp number |
| `fullName` | `String` | `required` | |
| `role` | `String` | `required` | |
| `dates` | `[String]` | `required` | Every individual `YYYY-MM-DD` day in the submitted range (expanded from the calendar picker's start/end, not stored as free text) |
| `status` | `String` | default `"pending"`, indexed | `pending` \| `approved` \| `rejected` |
| `submittedAt` | `Date` | default now | |
| `decidedAt` | `Date` | nullable | |
| `decidedBy` | `String` | nullable | Director who approved/rejected |
| `reason` | `String` | nullable | Rejection reason, sent back via WhatsApp |

**Indexes:** unique index on `id`; index on `staffId` (the emergency-broadcast
availability check); index on `phone`; index on `status` (the Director's
pending-approvals list).

---

## Collection: `emergencybroadcasts`

An urgent open-shift broadcast sent to all eligible staff; tracks each
candidate's individual response.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `_id` | `ObjectId` | Primary key (auto) | Mongo-generated document ID |
| `id` | `String` | `required, unique` | e.g. `EM-1783062180357` |
| `date` / `start` / `end` / `ambulance` | `String` | `required` | The open shift's details |
| `role` | `String` | default `"Any"` | Eligibility filter used when broadcasting |
| `candidates` | `[String]` | indexed | `staff.id`s who were eligible |
| `responses` | `[Response]` | | Per-candidate response subdocuments (below) |
| `status` | `String` | default `"open"`, indexed | `open` \| `filled` \| `expired` |
| `claimedBy` | `String` | nullable, references `staff.id` | Who accepted |
| `createdAt` | `Date` | default now | |
| `filledAt` | `Date` | nullable | |

**Subdocument `Response`** (embedded, no separate collection):

| Field | Type | Description |
|-------|------|-------------|
| `staffId` | `String` | references `staff.id` |
| `status` | `String` | `sent` \| `accepted` \| `declined` |
| `sentAt` | `Date` | |
| `respondedAt` | `Date` | nullable |

**Indexes:** unique index on `id`; multikey index on `candidates` (checking
"is this staffId eligible for the currently-open broadcast"); index on
`status`.

---

## Collection: `sessions`

The **current, in-progress** WhatsApp bot conversation for a phone number
(one active session per phone). This is bot conversation state, unrelated to
the `users` login sessions above.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `_id` | `ObjectId` | Primary key (auto) | Mongo-generated document ID |
| `phone` | `String` | `required, unique` | One active session per phone |
| `step` | `Number` | `required` | Index into the bot's `STEPS` array |
| `data` | `Mixed` | default `{}` | Answers collected so far |

**Indexes:** unique index on `phone`.

---

## Collection: `sessionhistories`

Permanent archive of every past session — populated instead of deleting a
session once it completes, expires, or is cancelled by a rejection (see
`archiveSession()` in `index.js`). Never deleted, so the same phone can
appear many times.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `_id` | `ObjectId` | Primary key (auto) | Mongo-generated document ID |
| `phone` | `String` | `required` | |
| `step` | `Number` | `required` | Step reached before the session ended |
| `data` | `Mixed` | default `{}` | Whatever was collected |
| `endedAt` | `Date` | `required` | |
| `reason` | `String` | `required` | `completed` \| `expired` \| `rejected` |

---

## Collection: `metas`

A generic single-value settings store — currently holds exactly one document.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `_id` | `ObjectId` | Primary key (auto) | Mongo-generated document ID |
| `key` | `String` | `required, unique` | Currently only `"lastAutoReleaseWeekStart"` |
| `value` | `Mixed` | nullable | The Monday date (`YYYY-MM-DD`) of the last week whose schedule was auto-sent |

**Indexes:** unique index on `key`.

---

## Collection: `rosters`

One document per `(year, month, role)` — the Monthly Schedule. `role` is
`Driver` or `Paramedic`; each holds its own 9-ambulance grid, independent of
the recurring-pattern `shifts` collection above.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `_id` | `ObjectId` | Primary key (auto) | Mongo-generated document ID |
| `year` | `Number` | `required` | e.g. `2026` |
| `month` | `Number` | `required` | `1`-`12` |
| `role` | `String` | `required` | `Driver` \| `Paramedic` |
| `roster` | `[Mixed]` | `required` | One row per date: `{ date, day, WOY, D1..D9: "W"\|""\|"PH"\|"L", subs? }` |
| `summary` | `Mixed` | `required` | Per-slot working/off/PH/leave day counts |
| `slotMap` | `Mixed` | default `{}` | Which staff member normally fills each slot: `{ D1: { staffId, name, phone }, ... }` |
| `status` | `String` | default `"draft"` | `draft` \| `published` — only published rotas are visible to staff |
| `publishedAt` / `publishedBy` | `Date` / `String` | nullable | Set on publish |
| `generatedBy` / `generatedAt` | `String` / `Date` | | Who/when last (re)generated |

A row's `subs` field (e.g. `{ D3: { staffId, name } }`) records who's
*actually* working a slot when it differs from `slotMap`'s nominal holder —
either covering a leave gap, or an additive one-off extra shift (see
`PUT /api/rota/shift` in `api-documentation.md`). Both cases matter for
correctly attributing real worked hours (`GET /api/rota/hours`) and for
Conflict Detection.

**Indexes:** unique compound index on `(year, month, role)` — regenerating
the same month+role upserts rather than duplicating.

---

## Collection: `conflicts`

A detected or manually-logged scheduling conflict, shown on the Director's
Conflict Detection tab.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `_id` | `ObjectId` | Primary key (auto) | Mongo-generated document ID |
| `id` | `String` | `required, unique` | `C-<timestamp>` (manual) or a deterministic `AUTO-<TYPE>-...` id (auto-detected, makes re-scanning idempotent) |
| `type` | `String` | `required` | `Double Booking` \| `Overtime Breach` \| `Understaffed Crew` \| `Missing Staff` (auto-detected) — any other free-text value is accepted for a manually-logged conflict |
| `staff` | `String` | `required` | A staff name, or a unit label like `AMB-04 crew` |
| `ambulance` | `String` | default `""` | Structured `AMB-0N`, where the conflict has a single one |
| `shift1` / `shift2` | `String` | `required` | Free-text detail — meaning varies by type (see `api-documentation.md`) |
| `date` | `String` | `required` | `YYYY-MM-DD` — for auto-detected conflicts, the date the fix actually lands on, not necessarily the week/month the issue was found in |
| `severity` | `String` | `required` | `High` \| `Medium` \| `Low` |
| `status` | `String` | default `"open"` | `open` \| `resolved` |
| `resolutionAction` | `String` | nullable | Which action resolved it, e.g. `auto_resolve`, `assign_replacement` — null until resolved |
| `resolvedBy` | `String` | nullable | Director email/id who resolved it |
| `detectedAt` / `resolvedAt` | `Date` | | |
| `meta` | `Mixed` | nullable | Structured pointer back to the real `Shift`/`Roster` record this came from — lets resolving it apply a real fix instead of just flipping status. `null` for manually-logged conflicts. |

**Indexes:** unique index on `id`; index on `status` (filtered constantly by
the dashboard and the resolve/reopen flows).

---

## Collection: `conflicthistories`

An immutable audit row per resolved/overridden conflict — written once, so
the Director has a permanent record independent of the live `conflicts`
documents (which keep changing as new ones are detected and old ones get
reopened).

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `_id` | `ObjectId` | Primary key (auto) | Mongo-generated document ID |
| `conflictId` | `String` | `required`, indexed | References `conflicts.id` (soft link — the conflict itself may later be deleted) |
| `type` / `staff` | `String` | `required` | Snapshot at resolution time |
| `detectedAt` / `resolvedAt` | `Date` | `required` | |
| `resolvedBy` | `String` | default `""` | |
| `originalAssignment` / `newAssignment` | `String` | default `""` | Human-readable before/after |
| `actionTaken` | `String` | `required` | e.g. `auto_resolve`, `assign_replacement`, `manual_edit` |

**Indexes:** index on `conflictId`.

---

## Relationships

```
User.staffId        ──> Staff.id            (optional; director accounts have none)
Shift.staffId        ──> Staff.id            (required)
LeaveRequest.phone    ─≈ Staff.phone         (soft link — matched by value, not enforced)
EmergencyBroadcast.candidates[] ──> Staff.id (many)
EmergencyBroadcast.claimedBy    ──> Staff.id (optional)
EmergencyBroadcast.responses[].staffId ──> Staff.id (many)
Session.phone / SessionHistory.phone ─≈ Staff.phone (soft link)
Roster.slotMap[].staffId ──> Staff.id (many; per-slot, per role+month)
Roster.roster[].subs[].staffId ──> Staff.id (many; per-date override)
Conflict.meta.staffId ──> Staff.id (optional; auto-detected only)
ConflictHistory.conflictId ─≈ Conflict.id (soft link — conflict may be deleted later)
```

`LeaveRequest.phone` and `Session.phone` are marked as "soft links" because
they're WhatsApp phone numbers captured at submission time, not enforced
foreign keys against `staff.phone` — the bot accepts leave applications from
any phone number that messages it, whether or not that number is already in
the `staff` directory (see `problem-statement.md` for why: self-service leave
submission shouldn't require a staff record to exist first).

---

## Sample Data

```js
// db.users.insertOne(...)
{
  email: "director@efar.com.sg",
  passwordHash: "$2a$10$...",          // bcrypt hash of "director123" (seed/demo only)
  name: "Operations Director",
  portal: "director",
  role: null,
  staffId: null,
}

// db.staff.insertOne(...)
{
  id: "S-001",
  name: "Kumar Raj",
  phone: "6591234501",
  role: "Paramedic",
  pattern: {
    mon: { start: "08:00", end: "18:00", ambulance: "AMB-01" },
    tue: null,
    wed: { start: "08:00", end: "18:00", ambulance: "AMB-01" },
    thu: null,
    fri: { start: "08:00", end: "18:00", ambulance: "AMB-02" },
    sat: null, sun: null,
  },
}

// db.leaverequests.insertOne(...)
{
  id: "LR-1783047845261",
  phone: "6583110462",
  fullName: "Phyu Sin Myat",
  role: "Driver",
  leaveDates: "10 Jul 2026",
  ambulance: "AMB-04",
  leaveType: "Annual Leave",
  mcDocument: "N/A",
  status: "approved",
  submittedAt: ISODate("2026-07-03T03:04:05.261Z"),
  approvedAt: ISODate("2026-07-03T03:04:12.870Z"),
}
```
