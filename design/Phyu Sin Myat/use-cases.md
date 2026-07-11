# Use Cases — Leave Type Management & Leave Coverage Status

This document covers the two features I built end-to-end: the
**admin-configurable Leave Type Management** module and the **Leave
Coverage Status** tracking on top of the existing leave-approval workflow.
It reflects the real, running code in
`backend/src/controllers/leaveTypeController.js`,
`backend/src/controllers/leaveController.js` (`confirmCoverage`),
`frontend/src/LeaveTypeManagement/*`, and `frontend/src/StaffLeave/StaffLeaveTab.jsx`.
For the rest of the leave workflow (submission, approval, rejection via
WhatsApp bot and web portal), see `../Bhargavi Venkatesh/use-cases.md`.

Three actors appear below:
- **Operations Director** — manages the leave-type catalog and confirms coverage.
- **Staff** (Paramedic / Driver / EMT) — sees only Released + Enabled leave types, and their own requests' coverage status.
- **System** — automatically moves coverage into "being arranged" the instant a request is approved.

---

## UC-LT01: Create a Leave Type (Director)

**Actor:** Operations Director
**Trigger:** Director opens Leave Type Management and clicks **Add Leave Type**.

**Main Flow:**
1. Director fills in name, optional description, optional max days/year (blank = unlimited), whether a supporting document is required, Release Status, and Availability.
2. Frontend calls `POST /api/leave-types` with the form body.
3. Backend validates required fields and enum values, checks the name isn't already taken (including against soft-deleted rows), and creates the record.
4. New types default to **Draft + Enabled** in the form — configured privately before being published to staff.
5. The new type appears immediately in the Director's table; staff do **not** see it yet if it's still Draft.

**Edge Cases / Alternative Flows:**
- Missing `name`/`requiresDocument`/`releaseStatus`/`enabledStatus` → `400`, e.g. `"name is required"`.
- `releaseStatus`/`enabledStatus` outside their allowed values → `400`, `"releaseStatus must be one of: Draft, Released"`.
- Duplicate `name` (case-sensitive exact match, including a soft-deleted type's name) → `400`, `"A leave type with that name already exists."`.
- A staff-portal token attempting this → `403` (enforced by `requireRole("director")`, never reaches the controller).

---

## UC-LT02: Release a Leave Type to Staff (Director)

**Actor:** Operations Director
**Trigger:** Director edits a Draft leave type and sets Release Status to Released.

**Main Flow:**
1. Director opens **Edit** on an existing (Draft) leave type.
2. Frontend calls `PUT /api/leave-types/:id` with `releaseStatus: "Released"` (other fields unchanged).
3. Backend updates the record. Because staff visibility is computed fresh on every `GET /api/leave-types` call (never cached), the change is live **immediately** — the very next time any staff member opens the Apply Leave form, the new type appears as a selectable option.

**Edge Cases:**
- Renaming to a name already used by another type → `400`, `"A leave type with that name already exists."`.
- Editing a type that's been soft-deleted or never existed → `404`, `"Leave type not found"`.
- A staff-portal token attempting this → `403`.

---

## UC-LT03: Temporarily Disable a Leave Type (Director)

**Actor:** Operations Director
**Trigger:** Director needs to stop new submissions under a type without un-publishing it (e.g. a leave type is over quota for the year) — clicks the one-click **Disable** shortcut in the table.

**Main Flow:**
1. Frontend calls `PUT /api/leave-types/:id` with every field unchanged except `enabledStatus: "Disabled"`.
2. Backend updates the record; `releaseStatus` is left untouched.
3. Staff immediately stop seeing this type as a selectable option on `POST /api/leave` (`400`, `"Invalid or currently unavailable leave type."` if they somehow still submit it, e.g. a stale cached form) — but the type still shows in the Director's own list (greyed out), and any **already-submitted** request under this type is completely unaffected, since `LeaveRequest.leaveType` only ever stored the plain name.
4. Director can re-enable later the same way (`enabledStatus: "Enabled"`), independent of `releaseStatus`.

**Edge Cases:**
- Disabling does **not** delete or unpublish the type — it remains visible to the Director and in historical requests.
- A staff-portal token attempting this → `403`.

---

## UC-LT04: Edit Leave Type Details (Director)

**Actor:** Operations Director
**Trigger:** Director updates a leave type's name, description, day allowance, or document requirement.

**Main Flow:**
1. Director opens **Edit**, changes any of the fields, and saves.
2. Frontend calls `PUT /api/leave-types/:id` with the full updated form.
3. Backend re-validates all fields (same rules as creation) and re-checks name uniqueness (excluding the record's own `id`), then saves.
4. If `requiresDocument` is turned on, any **future** submission of this type via `POST /api/leave` will require an MC upload; requests already submitted under the old rule are unaffected.

**Edge Cases:**
- Same validation/duplicate-name errors as UC-LT01.
- Type not found (soft-deleted or invalid id) → `404`.

---

## UC-LT05: Delete a Leave Type (Director)

**Actor:** Operations Director
**Trigger:** Director clicks **Delete** on a leave type that's no longer needed.

**Main Flow:**
1. Frontend shows a confirmation ("The record is kept (soft delete) — existing leave requests using it are unaffected — but staff will no longer be able to select it.").
2. On confirm, frontend calls `DELETE /api/leave-types/:id`.
3. Backend sets `deletedAt` and flips `enabledStatus` to `"Disabled"` — the document is **never physically removed**.
4. The type disappears from both the Director's and staff's lists (a soft-deleted row is excluded from every `list`/`getOne` query), but remains queryable directly in MongoDB for historical/audit purposes, and any leave request already submitted under its name keeps displaying exactly as before.

**Edge Cases:**
- Deleting an already-deleted or non-existent id → `404`, `"Leave type not found"`.
- A staff-portal token attempting this → `403`.

---

## UC-LT06: View Available Leave Types (Staff)

**Actor:** Staff (Paramedic / Driver / EMT)
**Trigger:** Staff opens the Apply Leave form in the self-service portal.

**Main Flow:**
1. Frontend calls `GET /api/leave-types` with the staff's token.
2. Backend returns only rows where `releaseStatus: "Released"`, `enabledStatus: "Enabled"`, and not soft-deleted.
3. Frontend renders one selectable card per returned type, replacing what used to be 4 hardcoded request-type cards.
4. Selecting a type whose `requiresDocument` is `true` (e.g. Medical Leave) shows the document-upload field; other types don't.

**Edge Cases:**
- No Released + Enabled types exist yet → the form shows an empty type list (a real, if unlikely, admin-configuration gap, not a bug).
- A type staff could see moments ago gets disabled mid-session → the stale card may still render client-side, but submitting it is rejected server-side with `400`, `"Invalid or currently unavailable leave type."` (server is always the source of truth, never trusts a stale client list).

---

## UC-LC01: Coverage Automatically Enters "Being Arranged" (System)

**Actor:** System
**Trigger:** A director approves a pending leave request (`POST /api/leave/approve/:id`, owned by Bhargavi).

**Main Flow:**
1. As part of the existing approval flow, `record.coverageStatus` is set to `"pending"` (meaning "being arranged") — no separate API call needed.
2. Staff immediately see their request's Coverage field change from `—` to **"Replacement Required"** on their own portal (UC-LC03).
3. The Director's Leave Management table shows a **"Mark Coverage Arranged"** action on this request from this point on (UC-LC02).

**Edge Cases:**
- A request that's rejected, not approved, never leaves `coverageStatus: "not_applicable"` — there's nothing to arrange coverage for.

---

## UC-LC02: Confirm Coverage Arranged (Director)

**Actor:** Operations Director
**Trigger:** Director has lined up a replacement for an approved leave request and clicks **Mark Coverage Arranged** (available in both the Leave Requests table and the Quick Actions panel).

**Main Flow:**
1. Frontend calls `POST /api/leave/:id/coverage` with no body — a deliberate, explicit director action rather than an automatic guess, since the team hasn't settled on an automatic "coverage confirmed" trigger yet.
2. Backend verifies the request is `status: "approved"` and not already `coverageStatus: "arranged"`, then sets `coverageStatus: "arranged"` and stamps `coverageArrangedAt`.
3. A `DecisionLog` entry (`decisionType: "leave_coverage_arranged"`, `status: "Covered"`) is written for the permanent audit trail.
4. The button disappears from this request (coverage is now resolved); staff see their Coverage field flip to **"Covered"** (UC-LC03).

**Edge Cases / Alternative Flows:**
- Request doesn't exist → `404`, `"Not found"`.
- Request is still `pending` or was `rejected` (never approved) → `400`, `"Only approved requests can have coverage confirmed."`.
- Coverage was already confirmed once → `400`, `"Coverage is already marked as arranged."` — not re-confirmable, prevents a duplicate audit entry.
- A staff-portal token attempting this → `403`.

---

## UC-LC03: View My Request's Coverage Status (Staff)

**Actor:** Staff (Paramedic / Driver / EMT)
**Trigger:** Staff opens "My Leave Requests" or a request's View Details modal.

**Main Flow:**
1. Frontend reads `r.coverageStatus` directly off each of the staff member's own leave requests (already included in `GET /api/leave`, no separate call needed).
2. The table/detail view renders one of three states:
   - `not_applicable` → `—` (request not yet approved, or rejected)
   - `pending` → **"Replacement Required"** (red)
   - `arranged` → **"Covered"** (green)
3. This is shown alongside the existing approval `status` badge, as an independent second signal — a request can be "Approved" while coverage is still "Replacement Required".

**Edge Cases:**
- No special handling needed — the field always has a default value (`not_applicable`), so older, pre-feature leave requests render correctly (as `—`) without a migration.
