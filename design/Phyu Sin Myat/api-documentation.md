# API Documentation — Leave Type Management & Leave Coverage Status

**Base URL (local):** `http://localhost:3001`
**Routes:** `backend/src/routes/leaveTypeRoutes.js`, `backend/src/routes/leaveRoutes.js` (the `:id/coverage` route)
**Controllers:** `backend/src/controllers/leaveTypeController.js`, `backend/src/controllers/leaveController.js` (`confirmCoverage`)
**Model:** `backend/src/models/LeaveType.js` (new); `backend/src/models/LeaveRequest.js` (`coverageStatus`, `coverageArrangedAt` fields, added)

This documents the two features I built end-to-end: the **admin-configurable
Leave Type Management module** (`/api/leave-types/*`) and the **leave
coverage-confirmation endpoint** (`POST /api/leave/:id/coverage`), including
the `coverageStatus` lifecycle it introduces on `LeaveRequest`. For the rest
of the platform (auth, staff, shifts, emergency, rota, conflicts, and the
other `/api/leave/*` endpoints), see `../Bhargavi Venkatesh/api-documentation.md`.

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

## Error Code Summary

| Status | Meaning | When (this feature set) |
|--------|---------|--------------------------|
| `400` | Bad Request | Missing/invalid field, duplicate `name`, or an invalid state transition (e.g. confirming coverage twice) |
| `403` | Forbidden | A staff token calling a director-only route |
| `404` | Not Found | No document exists with the given `id` (or it's soft-deleted) |
| `500` | (uncaught) | Not explicitly handled — surfaces as Express's default 500 handler |
