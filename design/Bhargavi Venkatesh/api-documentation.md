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

### `DELETE /api/leave/:id` 🔒
Permanently deletes a leave request record.

**Response `200`:** `{ "message": "Leave request deleted." }`
**Errors:** `404` `{ "error": "Not found" }`.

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

---

## Error Code Summary

| Status | Meaning | When |
|--------|---------|------|
| `400` | Bad Request | Missing/invalid required field in the request body |
| `401` | Unauthorized | Missing/invalid/expired token on a protected route, or wrong login credentials |
| `404` | Not Found | No document exists with the given `id` |
| `500` | (uncaught) | Not explicitly handled — an unexpected server/DB error surfaces as Express's default 500 handler |
