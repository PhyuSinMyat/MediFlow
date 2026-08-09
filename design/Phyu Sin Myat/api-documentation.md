# API Documentation — Leave Type Management, Leave Coverage Status & Employee Lifecycle

**Base URL (local):** `http://localhost:3001`
**Routes:** `backend/src/routes/leaveTypeRoutes.js`, `backend/src/routes/leaveRoutes.js` (the `:id/coverage` route), `backend/src/routes/staffRoutes.js` (the `:id/status` route + updated `GET`/`DELETE`)
**Controllers:** `backend/src/controllers/leaveTypeController.js`, `backend/src/controllers/leaveController.js` (`confirmCoverage`), `backend/src/controllers/staffController.js` (`updateStatus` + updated `list`/`create`/`remove`)
**Model:** `backend/src/models/LeaveType.js` (new); `backend/src/models/LeaveRequest.js` (`coverageStatus`, `coverageArrangedAt` fields, added); `backend/src/models/Staff.js` (`status`, `hireDate`, `endDate`, `statusReason`, `deletedAt` fields, added); `backend/src/models/DecisionLog.js` (`staff_status_changed` added to the `decisionType` enum)

This documents the three features I built end-to-end: the **admin-configurable
Leave Type Management module** (`/api/leave-types/*`), the **leave
coverage-confirmation endpoint** (`POST /api/leave/:id/coverage`), including
the `coverageStatus` lifecycle it introduces on `LeaveRequest`, and the
**Employee Lifecycle (onboarding/offboarding) status** built on top of the
existing Staff directory (`/api/staff/*`). For the rest of the platform
(auth, shifts, emergency, rota, conflicts, and the other `/api/leave/*`
endpoints), see `../Bhargavi Venkatesh/api-documentation.md`.

## Authentication & Roles

All routes below require a valid JWT (`Authorization: Bearer <token>`),
enforced by `requireAuth` — see `../Bhargavi Venkatesh/api-documentation.md`
for how tokens are issued. Beyond that:

- `GET /api/leave-types` and `GET /api/leave-types/:id` — either portal, but
  the **response is role-scoped** (see below), not merely role-gated.
- `POST /api/leave-types`, `PUT /api/leave-types/:id`, `DELETE
  /api/leave-types/:id` — **Operations Director only**, enforced by
  `requireRole("director")`. A staff token receives `403`.
- `POST /api/leave/:id/coverage` — **Operations Director only**, same
  enforcement. A staff token receives `403`.
- `GET /api/staff` and `GET /api/staff/:id` — no role gate at all (both
  portals read the directory).
- `POST /api/staff`, `PUT /api/staff/:id`, `PUT /api/staff/:id/pattern`,
  `PUT /api/staff/:id/status`, `DELETE /api/staff/:id` — **Operations
  Director only**, enforced by `requireRole("director")`. A staff token
  receives `403`.

---

## Data model — `LeaveType`

| Field              | Type    | Notes |
|--------------------|---------|-------|
| `id`               | String  | Server-generated, e.g. `LT-1783062180357` |
| `name`             | String  | Unique, min 2 chars |
| `description`      | String  | Optional, defaults to `""` |
| `maxDays`          | Number  | Optional; `null`/omitted = unlimited / not tracked |
| `requiresDocument` | Boolean | e.g. `true` for Medical Leave — gates the MC-upload requirement on `POST /api/leave` |
| `releaseStatus`    | enum    | `"Draft"` \| `"Released"` — controls staff **visibility** |
| `enabledStatus`    | enum    | `"Enabled"` \| `"Disabled"` — controls **availability for new requests**, independent of `releaseStatus` |
| `deletedAt`        | Date    | `null` unless soft-deleted; a deleted type is hidden from *everyone* but never physically removed |

`releaseStatus` and `enabledStatus` are two **independent** statuses,
deliberately never combined into one field — a type can be Released +
Disabled (staff still see it in history/read views, but can't select it for
a new request) or Draft + Enabled (fully configured, just not published
yet). **Staff visibility rule:** `releaseStatus === "Released" &&
enabledStatus === "Enabled" && deletedAt === null`. The Director portal sees
every non-deleted row regardless of status.

---

## Leave Type Management

### `GET /api/leave-types` 🔒
Lists leave types. **Response is filtered by the caller's portal:**

- `portal: "staff"` → only rows where `releaseStatus: "Released"` **and**
  `enabledStatus: "Enabled"` (soft-deleted rows always excluded).
- `portal: "director"` → every non-deleted row, including Drafts and
  Disabled types.

**Response `200`:**
```json
[
  {
    "id": "LT-1783062180357",
    "name": "Annual Leave",
    "description": "Standard yearly entitlement",
    "maxDays": 14,
    "requiresDocument": false,
    "releaseStatus": "Released",
    "enabledStatus": "Enabled",
    "deletedAt": null,
    "createdAt": "2026-07-01T02:00:00.000Z",
    "updatedAt": "2026-07-01T02:00:00.000Z"
  }
]
```

---

### `GET /api/leave-types/:id` 🔒
One leave type by `id`. Same soft-delete exclusion as above (no
role-based field filtering on a single-record read).

**Response `200`:** a single leave type object (shape as above).

**Errors:**
| Status | Body | Cause |
|--------|------|-------|
| `404` | `{ "error": "Leave type not found" }` | No non-deleted record with that `id` |

---

### `POST /api/leave-types` 🔒 director
Creates a new leave type, defaulting to `Draft` + whatever `enabledStatus`
is sent (v1 convention: create as Draft + Enabled, then release when ready).

**Request:**
```json
{
  "name": "Training Leave",
  "description": "Professional development leave",
  "maxDays": 5,
  "requiresDocument": false,
  "releaseStatus": "Draft",
  "enabledStatus": "Enabled"
}
```
(`description` and `maxDays` are optional — omit `maxDays` for unlimited.)

**Response `200`:** the created leave type object, including the
server-generated `id`.

**Validation** (`backend/src/middleware/validate.js`, declared in
`leaveTypeRoutes.js`):
| Field | Rule |
|-------|------|
| `name` | required, string, min length 2 |
| `requiresDocument` | required, boolean |
| `releaseStatus` | required, one of `Draft`, `Released` |
| `enabledStatus` | required, one of `Enabled`, `Disabled` |

**Errors:**
| Status | Body | Cause |
|--------|------|-------|
| `403` | `{ "error": "Forbidden" }` | Caller is not the director portal |
| `400` | `{ "error": "name is required" }` | Missing/empty required field (first failing field; full list in `errors[]`) |
| `400` | `{ "error": "releaseStatus must be one of: Draft, Released" }` | Invalid enum value |
| `400` | `{ "error": "A leave type with that name already exists." }` | `name` collides with an existing record (including soft-deleted ones — name uniqueness is global) |

---

### `PUT /api/leave-types/:id` 🔒 director
Full-record update — same validation rules as `POST`. Toggling
`releaseStatus` and/or `enabledStatus` here **takes effect immediately**:
the very next `GET /api/leave-types` a staff member makes reflects it, since
visibility is computed fresh on every request, never cached.

**Request:**
```json
{
  "name": "Training Leave",
  "description": "Professional development leave",
  "maxDays": 5,
  "requiresDocument": false,
  "releaseStatus": "Released",
  "enabledStatus": "Enabled"
}
```

**Response `200`:** the updated leave type object.

**Errors:**
| Status | Body | Cause |
|--------|------|-------|
| `403` | `{ "error": "Forbidden" }` | Caller is not the director portal |
| `400` | same shape as `POST` | Failed validation |
| `400` | `{ "error": "A leave type with that name already exists." }` | `name` collides with a *different* record |
| `404` | `{ "error": "Leave type not found" }` | No non-deleted record with that `id` |

---

### `DELETE /api/leave-types/:id` 🔒 director
**Soft delete** — sets `deletedAt` and flips `enabledStatus` to `"Disabled"`
(belt-and-suspenders for any code path that only checks `enabledStatus`).
The document is never physically removed: existing `LeaveRequest` records
only ever store the leave type's plain `name` as a string, never a live
reference back to this collection, so past requests keep displaying
correctly regardless of what happens to the `LeaveType` row afterwards.

**Response `200`:** `{ "message": "Leave type deleted." }`

**Errors:**
| Status | Body | Cause |
|--------|------|-------|
| `403` | `{ "error": "Forbidden" }` | Caller is not the director portal |
| `404` | `{ "error": "Leave type not found" }` | No non-deleted record with that `id` (already deleted, or never existed) |

---

## Integration point: `POST /api/leave` (owned by Bhargavi, updated by me)

`leaveController.create` (staff self-service leave submission) no longer
validates `leaveType` against a hardcoded array — it now looks up the live
`LeaveType` collection:

```js
LeaveType.findOne({ name: leaveType, releaseStatus: "Released", enabledStatus: "Enabled", deletedAt: null })
```

A request naming a type that's Draft, Disabled, or deleted is rejected with
`400 { "error": "Invalid or currently unavailable leave type." }`. If the
matched type has `requiresDocument: true`, the existing MC-upload
requirement (`400 { "error": "A supporting document upload is required for <type>." }`)
now reads that flag from `LeaveType` instead of a hardcoded `=== "Medical Leave"`
check. This doesn't affect any request already submitted under a type
that's since been disabled/un-released/deleted, since `LeaveRequest` only
ever stores the plain type name.

---

## Leave Coverage Status

`LeaveRequest.coverageStatus` tracks the replacement-coverage step
separately from the approval decision itself:

| Value | Meaning |
|-------|---------|
| `not_applicable` | Default — request is pending/rejected, or predates this feature |
| `pending` | Request just got approved; a replacement is still being arranged |
| `arranged` | Director has confirmed a replacement is lined up |

**Lifecycle:** `not_applicable` → (`POST /api/leave/approve/:id`, owned by
Bhargavi, sets `coverageStatus: "pending"` on approval) → `arranged` (via
the endpoint below). `coverageArrangedAt` is stamped when it flips to
`arranged`.

### `POST /api/leave/:id/coverage` 🔒 director
Confirms a replacement has actually been lined up for an already-approved
request. Deliberately a manual, explicit director action rather than
auto-derived from the roster sync — the team hasn't settled on an automatic
trigger yet.

**Request:** no body required.

**Response `200`:**
```json
{
  "message": "Coverage marked as arranged.",
  "record": {
    "id": "LR-1783062180357",
    "status": "approved",
    "coverageStatus": "arranged",
    "coverageArrangedAt": "2026-07-11T09:15:00.000Z",
    "...": "...rest of the LeaveRequest fields, unchanged"
  }
}
```

Also logs a `DecisionLog` entry (`decisionType: "leave_coverage_arranged"`,
`status: "Covered"`) — purely additive, no schema change to `DecisionLog`.

**Errors:**
| Status | Body | Cause |
|--------|------|-------|
| `403` | `{ "error": "Forbidden" }` | Caller is not the director portal |
| `404` | `{ "error": "Not found" }` | No leave request with that `id` |
| `400` | `{ "error": "Only approved requests can have coverage confirmed." }` | Request is still `pending` or was `rejected` |
| `400` | `{ "error": "Coverage is already marked as arranged." }` | Coverage was already confirmed once (not re-confirmable) |

---

## Employee Lifecycle (Staff Onboarding/Offboarding)

Adds a real employment-lifecycle status to `Staff` (previously a record just
existed or didn't — deleting it was a genuine hard delete). Status is
independent of `deletedAt`: a terminated employee still shows in the
directory (with a "Terminated" badge) until someone explicitly archives the
record — same split `LeaveRequest`/`LeaveType` already use between a status
field and a soft-delete flag.

### Data model additions — `Staff`

| Field | Type | Notes |
|-------|------|-------|
| `status` | enum | `"onboarding"` \| `"active"` \| `"offboarding"` \| `"terminated"`. Default `"active"` (existing records were backfilled to this). New hires created via `POST /api/staff` are set to `"onboarding"` explicitly, overriding the schema default. |
| `hireDate` | Date | Set server-side to "now" on `POST /api/staff`. Never collected as a form field. |
| `endDate` | Date | Planned/actual last working day. `null` unless offboarding/terminated. |
| `statusReason` | String | Why the last status change happened. `null` for direct transitions (Activate/Reactivate) that don't require one. |
| `deletedAt` | Date | Soft-delete marker — `null` unless archived via `DELETE /api/staff/:id`. |

Deliberately **not** an `"on_leave"` status — that's what the existing
`LeaveRequest` feature already tracks; a second, competing source of truth
for the same fact would just create drift between the two.

### `GET /api/staff` (updated)
Excludes archived (`deletedAt` set) records by default —
`?includeArchived=true` includes them, same query-param convention as
`GET /api/leave`.

### `POST /api/staff` (updated)
Unchanged request shape (`name`, `phone`, `role`, `employmentType`,
`emergencyContact`). Response now also includes `status: "onboarding"` and
`hireDate` (both server-set).

### `PUT /api/staff/:id/status` 🔒 director *(new)*
Moves a staff record's employment status, enforcing which transitions are
actually legal — a direct API call can't skip straight from `"onboarding"`
to `"terminated"`, and an archived record can't have its status changed at
all until restored.

```
onboarding  -> active | terminated
active      -> offboarding
offboarding -> active | terminated
terminated  -> active                 // reactivation / rehire
```

**Request:**
```json
{ "status": "offboarding", "reason": "Resigned — moving overseas", "endDate": "2026-09-01" }
```
`reason` is **required** when `status` is `"offboarding"` or `"terminated"`
(optional/ignored for the two reactivating transitions). `endDate` is
optional in both directions — omitted on `"terminated"` defaults to today.

**Response `200`:** the updated staff record.

Also logs a `DecisionLog` entry (`decisionType: "staff_status_changed"`,
`sourceType: "Staff"`) with `before`/`after` snapshots of `{status, endDate}`
— same fire-and-forget, `try/catch`-wrapped convention as
`leaveController.js`'s approve/reject calls.

**Errors:**
| Status | Body | Cause |
|--------|------|-------|
| `403` | `{ "error": "Forbidden" }` | Caller is not the director portal |
| `400` | `{ "error": "status is required" }` | Shape validation (`validateBody(statusFields)` in `staffRoutes.js`) — runs before the controller ever sees the request, so this and the row below never reach the transition/reason logic at all |
| `400` | `{ "error": "status must be one of: onboarding, active, offboarding, terminated" }` | `status` is present but not a valid enum value — same shape-validation layer as above |
| `404` | `{ "error": "Staff not found" }` | No record with that `id` |
| `400` | `{ "error": "This staff record is archived — restore it before changing status." }` | Record has `deletedAt` set |
| `400` | `{ "error": "Cannot move from \"active\" to \"terminated\"." }` | Requested `status` isn't a legal transition from the current one |
| `400` | `{ "error": "A reason is required for this change." }` | Moving to `offboarding`/`terminated` with no `reason` |

Covered end-to-end by `backend/tests/Phyu Sin Myat/staff-status-api.test.js` (hits the real HTTP route, so the shape-validation rows above are proven, not just read off `staffRoutes.js`) — the business-rule rows are covered separately by `staff-lifecycle.test.js`, which calls the controller directly.

### `DELETE /api/staff/:id` (updated — now a soft delete)
No longer a hard delete. Sets `deletedAt`; the document is never physically
removed, so every `Shift`/`Availability`/`User` row still pointing at this
`staffId` keeps a real (if now-archived) record to resolve against, instead
of silently dangling.

**Response `200`:** `{ "message": "Staff member archived." }`

**Errors:**
| Status | Body | Cause |
|--------|------|-------|
| `403` | `{ "error": "Forbidden" }` | Caller is not the director portal |
| `404` | `{ "error": "Staff not found" }` | No non-archived record with that `id` (already archived, or never existed) |

### Cross-cutting: `ACTIVE_STAFF_FILTER`
A shared Mongoose filter exported from `Staff.js` —
`{ deletedAt: null, status: { $ne: "terminated" } }` — spread into every
service that queries `Staff` for scheduling, coverage, recommendations, or
counts (dashboard summary, emergency broadcasts, the WhatsApp bot's staff
lookup, replacement-candidate ranking, roster generation, leave-balance
checks, global search, and more), so a terminated or archived employee
never gets scheduled, broadcast to, or suggested as a replacement.
`onboarding`/`offboarding` staff are deliberately still included — they're
real people the app needs to keep scheduling/counting right up until
they're actually terminated. Two call sites are a deliberate exception,
left unfiltered: `conflictController.enrichConflicts` and
`rotaService.calculateStaffHours` both label **historical** records (past
conflicts, past-month hours-worked reports), where filtering out a
since-departed employee would silently blank out real historical data.

---

## Error Code Summary

| Status | Meaning | When (this feature set) |
|--------|---------|--------------------------|
| `400` | Bad Request | Missing/invalid field, duplicate `name`, an invalid state transition (e.g. confirming coverage twice, or an illegal staff status move) |
| `403` | Forbidden | A staff token calling a director-only route |
| `404` | Not Found | No document exists with the given `id` (or it's soft-deleted/archived) |
| `500` | (uncaught) | Not explicitly handled — surfaces as Express's default 500 handler |
