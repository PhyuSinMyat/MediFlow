# Database Schema — Leave Type Management & Leave Coverage Status

**Engine:** MongoDB (Atlas, cloud-hosted) via Mongoose ODM.
**Models in code:** `backend/src/models/LeaveType.js` (new collection);
`backend/src/models/LeaveRequest.js` (two fields added to the existing
`leaverequests` collection).

This documents the storage behind the two features I built: the
**`leavetypes`** collection (a new, admin-managed catalog) and the
**`coverageStatus`**/`coverageArrangedAt` fields added onto the existing
`leaverequests` collection. The platform's other collections (`users`,
`staff`, `shifts`, `emergencybroadcasts`, `sessions`, `sessionhistories`,
`metas`, `rosters`, `conflicts`, `conflicthistories`) and the rest of the
`leaverequests` schema are documented in
`../Bhargavi Venkatesh/database-schema.md`. This feature **reads** from
`leaverequests` (to validate a submission's `leaveType` and to confirm
coverage) but only writes new documents to `leavetypes`.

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

## Relationships

```
LeaveRequest.leaveType  ─≈ LeaveType.name   (soft link — matched by value, not id; see below)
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
```
