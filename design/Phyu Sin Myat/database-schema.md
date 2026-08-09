# Database Schema — Leave Type Management, Leave Coverage Status & Employee Lifecycle

**Engine:** MongoDB (Atlas, cloud-hosted) via Mongoose ODM.
**Models in code:** `backend/src/models/LeaveType.js` (new collection);
`backend/src/models/LeaveRequest.js` (two fields added to the existing
`leaverequests` collection); `backend/src/models/Staff.js` (five fields
added to the existing `staff` collection); `backend/src/models/DecisionLog.js`
(`staff_status_changed` added to the `decisionType` enum — no new field).

This documents the storage behind the three features I built: the
**`leavetypes`** collection (a new, admin-managed catalog), the
**`coverageStatus`**/`coverageArrangedAt` fields added onto the existing
`leaverequests` collection, and the **employment-lifecycle fields** added
onto the existing `staff` collection. The platform's other collections
(`users`, `shifts`, `emergencybroadcasts`, `sessions`, `sessionhistories`,
`metas`, `rosters`, `conflicts`, `conflicthistories`) and the rest of the
`leaverequests`/`staff` schemas are documented in
`../Bhargavi Venkatesh/database-schema.md`. This feature set **reads** from
`leaverequests` (to validate a submission's `leaveType` and to confirm
coverage) and from `staff` (almost every scheduling/coverage service now
reads `status`/`deletedAt`) but only writes new documents to `leavetypes`.

---

## Collection: `leavetypes` (new)

The admin-configurable catalog of leave types staff can apply for —
replaces a hardcoded 4-item array (`Medical Leave`, `Annual Leave`,
`Emergency Leave`, `Unpaid Leave`) that used to be duplicated across the
backend and 4 separate places in the frontend.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `_id` | `ObjectId` | Primary key (auto) | Mongo-generated document ID |
| `id` | `String` | `required, unique` | Human-readable ID, e.g. `LT-1783062180357` |
| `name` | `String` | `required, unique` | Display name, e.g. `Annual Leave`. Global uniqueness includes soft-deleted rows. |
| `description` | `String` | default `""` | Optional admin-facing note |
| `maxDays` | `Number` | default `null` | Annual day allowance; `null` = unlimited / not tracked |
| `requiresDocument` | `Boolean` | default `false` | Gates the MC-upload requirement on `POST /api/leave` (see `../Bhargavi Venkatesh/api-documentation.md`) |
| `releaseStatus` | `String` | default `"Draft"`, enum `["Draft","Released"]` | Controls **staff visibility** |
| `enabledStatus` | `String` | default `"Enabled"`, enum `["Enabled","Disabled"]` | Controls **availability for new requests**, independent of `releaseStatus` |
| `deletedAt` | `Date` | default `null` | Soft-delete marker — set (never a real delete) by `DELETE /api/leave-types/:id` |
| `createdAt` / `updatedAt` | `Date` | auto (`timestamps: true`) | Mongoose-managed |

**Indexes:** unique index on `id`; unique index on `name`.

### Why two independent status fields instead of one

`releaseStatus` and `enabledStatus` are deliberately kept separate rather
than collapsed into a single `status` enum, because they answer two
different questions that change independently in practice:

| `releaseStatus` | `enabledStatus` | Meaning |
|---|---|---|
| Draft | Enabled | Admin is still configuring it; invisible to staff (Scenario 1) |
| Released | Enabled | Live — staff can see and select it |
| Released | Disabled | Staff who already applied under it still see the record; nobody can select it for a **new** request (Scenario 3) — e.g. temporarily suspending a leave type without unpublishing it |
| Draft | Disabled | Configured but neither published nor available — the "fully off" state |

**Staff visibility rule** (`leaveTypeController.list`): a row is returned to
a `portal: "staff"` caller only if `releaseStatus === "Released" &&
enabledStatus === "Enabled" && deletedAt === null`. The Director portal
always sees every non-deleted row, regardless of either status, so drafts
and disabled types can still be reviewed/edited/re-enabled.

### Soft delete, not hard delete

`DELETE /api/leave-types/:id` sets `deletedAt` (and, belt-and-suspenders,
flips `enabledStatus` to `"Disabled"`) rather than removing the document.
This matters because `leaverequests.leaveType` stores the type's plain
**name as a string**, never a live reference back to this collection (see
Relationships below) — so a past leave request must keep rendering
correctly forever, even after the type it was submitted under is later
deleted, disabled, or unreleased.

---

## Fields added to `leaverequests` (existing collection, owned by Bhargavi)

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `coverageStatus` | `String` | default `"not_applicable"`, enum `["not_applicable","pending","arranged"]` | Tracks the replacement-coverage step **separately** from `status` (pending/approved/rejected) |
| `coverageArrangedAt` | `Date` | default `null` | Stamped the moment `coverageStatus` flips to `"arranged"` |

**Why a separate field instead of extending `status`:** the existing
`status` enum (`pending`/`approved`/`rejected`) is checked directly in 5+
places across both apps (approve/reject guards, the roster-impact ternary,
three separate "hide Approve/Reject buttons" checks, and
`DecisionHistory`'s status filter). Extending that enum to also express
"approved, but still arranging cover" vs. "approved and covered" would have
touched every one of those call sites. A new, independent field has zero
blast radius against existing `status`-based logic and models a genuinely
separate concern: *approval* is a decision about the request; *coverage* is
an operational follow-up that only exists once a request is approved.

**State transitions** (all enforced in `leaveController.js`, not schema-level):

```
not_applicable ──(request submitted)──> not_applicable   // stays until approved
not_applicable ──(director approves, POST /api/leave/approve/:id)──> pending
pending        ──(director confirms, POST /api/leave/:id/coverage)──> arranged
arranged       ──(POST /api/leave/:id/coverage again)──> 400 rejected, no transition (not re-confirmable)
```

A request that is `rejected` (never approved) never leaves
`coverageStatus: "not_applicable"` — there is nothing to cover.

---

## Fields added to `staff` (existing collection, owned by Bhargavi)

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `status` | `String` | default `"active"`, enum `["onboarding","active","offboarding","terminated"]`, indexed | Employment lifecycle — see state diagram below |
| `hireDate` | `Date` | default `null` | Set server-side to "now" when the record is created — never a form field |
| `endDate` | `Date` | default `null` | Planned/actual last working day; set on `offboarding`/`terminated`, cleared on reactivation |
| `statusReason` | `String` | default `null` | Why the last status change happened |
| `deletedAt` | `Date` | default `null`, indexed | Soft-delete marker, same convention as `LeaveType.deletedAt` |
| `createdAt` / `updatedAt` | `Date` | auto (`timestamps: true`, added) | Mongoose-managed — the collection had no timestamps before this |

**Why `status` and `deletedAt` are independent fields, not one:** same
reasoning as `LeaveRequest.status` vs `.archived` — a terminated employee is
still a meaningful, visible record (their history, past hours, past
conflicts all still matter) right up until someone makes the separate,
deliberate choice to archive them out of the default directory view.
Collapsing the two would mean either terminated staff vanish from view
immediately (losing that visibility) or archiving would have to imply a
specific status (losing the ability to archive an onboarding record that
was created by mistake, say, without it looking like a termination).

**State diagram** (enforced in `staffController.updateStatus`, not schema-level):

```
onboarding ──(Activate)────────────► active
onboarding ──(reject before start)─► terminated
active     ──(Start Offboarding)───► offboarding
offboarding──(cancel offboarding)──► active
offboarding──(Terminate)───────────► terminated
terminated ──(Reactivate / rehire)─► active
```

Every arrow is a `PUT /api/staff/:id/status` call; `reason` is required on
the two arrows moving into `offboarding`/`terminated`, optional on the rest.

### Why not an `"on_leave"` status
`LeaveRequest` already tracks approved leave independently — adding a
second, `Staff`-level status for the same fact would create two competing
sources of truth that could drift out of sync with each other. Lifecycle
status here only ever answers "does this person currently work here, and
where are they in that arc," never "are they on leave today."

### `ACTIVE_STAFF_FILTER` — a query filter, not a schema field
Exported as a constant from `Staff.js`:
```js
export const ACTIVE_STAFF_FILTER = { deletedAt: null, status: { $ne: "terminated" } };
```
Spread into `Staff.find(...)` across 17 services (dashboard summary,
recommendation engine, emergency broadcasts, the WhatsApp bot's phone
lookup, roster/rota generation, leave-balance checks, global search, and
more) so a terminated or archived employee is never treated as available —
`onboarding`/`offboarding` staff are deliberately still included. Two call
sites keep the old unfiltered `Staff.find()` on purpose —
`conflictController.enrichConflicts` and `rotaService.calculateStaffHours` —
because both label historical records (past conflicts, past-month hours),
where excluding a since-departed employee would silently erase real
historical data rather than correctly reflect who's currently active.

---

## Relationships

```
LeaveRequest.leaveType  ─≈ LeaveType.name   (soft link — matched by value, not id; see below)
Shift.staffId / Availability.staffId / User.staffId  ─≈ Staff.id   (loose string reference, no Mongoose ref/ObjectId — pre-existing pattern, unchanged by this feature)
```

This is a **soft link**, and deliberately so: `LeaveRequest.leaveType` was
already a plain string field before this feature existed (populated by the
WhatsApp bot, which has its own separate hardcoded leave-type whitelist that
does **not** read from `LeaveType` — a known gap, not solved by this
feature). Turning it into a hard foreign key (storing `LeaveType.id`
instead of the name) would have required a data migration across every
existing `LeaveRequest` document and would have broken the moment a
`LeaveType` is soft-deleted (the reference would dangle). Matching by name
at submission time (`POST /api/leave`, see the "Integration point" section
of `api-documentation.md`) keeps every existing and future leave request
self-contained and immune to later changes to the `LeaveType` catalog.

---

## Sample Data

```js
// db.leavetypes.insertOne(...)
{
  id: "LT-1783062180357",
  name: "Annual Leave",
  description: "Standard yearly entitlement",
  maxDays: 14,
  requiresDocument: false,
  releaseStatus: "Released",
  enabledStatus: "Enabled",
  deletedAt: null,
  createdAt: ISODate("2026-07-01T02:00:00.000Z"),
  updatedAt: ISODate("2026-07-01T02:00:00.000Z"),
}

// db.leavetypes.insertOne(...) — a type still being configured
{
  id: "LT-1783062199999",
  name: "Training Leave",
  description: "Professional development leave",
  maxDays: 5,
  requiresDocument: false,
  releaseStatus: "Draft",
  enabledStatus: "Enabled",
  deletedAt: null,
  createdAt: ISODate("2026-07-11T09:00:00.000Z"),
  updatedAt: ISODate("2026-07-11T09:00:00.000Z"),
}

// db.leaverequests — the two fields this feature adds, on an existing document
{
  id: "LR-1783047845261",
  // ...fullName, role, leaveDates, ambulance, leaveType, mcDocument, etc.
  // (see ../Bhargavi Venkatesh/database-schema.md for the rest)
  status: "approved",
  coverageStatus: "arranged",
  coverageArrangedAt: ISODate("2026-07-11T09:15:00.000Z"),
}

// db.staff — the five fields this feature adds, on an existing document
{
  id: "S-1786200073552",
  // ...name, phone, role, employmentType, emergencyContact, pattern, etc.
  // (see ../Bhargavi Venkatesh/database-schema.md for the rest)
  status: "onboarding",
  hireDate: ISODate("2026-08-08T14:41:13.000Z"),
  endDate: null,
  statusReason: null,
  deletedAt: null,
  createdAt: ISODate("2026-08-08T14:41:13.000Z"),
  updatedAt: ISODate("2026-08-08T14:41:13.000Z"),
}

// db.staff — an employee mid-offboarding
{
  id: "S-004",
  status: "offboarding",
  hireDate: ISODate("2025-03-01T00:00:00.000Z"),
  endDate: ISODate("2026-09-01T00:00:00.000Z"),
  statusReason: "Resigned — moving overseas",
  deletedAt: null,
  updatedAt: ISODate("2026-08-08T10:41:13.000Z"),
}
```
