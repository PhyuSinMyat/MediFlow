# API Documentation — Auto-Rota Endpoints

**Base URL (local):** `http://localhost:3001`
**Route file:** `backend/src/routes/rotaRoutes.js`
**Controller:** `backend/src/controllers/rotaController.js`
**Service:** `backend/src/services/rotaService.js`

This documents the `/api/rota/*` endpoints — the auto-rota / monthly scheduling
feature. For the platform-wide auth, leave, staff, shift, and emergency
endpoints, see `../Bhargavi Venkatesh/api-documentation.md`.

## Authentication & Roles

All `/api/rota/*` routes require a valid JWT (`Authorization: Bearer <token>`),
enforced by `requireAuth`. Beyond that:

- `GET /api/rota/my` — any authenticated portal (staff or director), but only
  returns **published** rotas.
- **Every other route below is Operations Director only**, enforced by
  `requireRole("director")` in `rotaRoutes.js`. A staff token on these returns
  `403`.

Roster cell legend: `W` = working, `PH` = public holiday (off), `L` = approved
leave (off), empty string = rest/off day.

---

### `POST /api/rota/generate` 🔒 director
Generates **draft** rotas for both Drivers **and** Paramedics for the month,
maps the 9 slots onto real staff, and overlays approved leave.

**Request:**
```json
{ "year": 2026, "month": 7 }
```
(`year`/`month` may be sent as strings — the controller `parseInt`s both.)

**Response `200`:**
```json
{
  "driver":    { "year": 2026, "month": 7, "role": "Driver",    "status": "draft", "roster": [ … ], "summary": { … }, "slotMap": { … } },
  "paramedic": { "year": 2026, "month": 7, "role": "Paramedic", "status": "draft", "roster": [ … ], "summary": { … }, "slotMap": { … } }
}
```

**Errors:**
| Status | Body | Cause |
|--------|------|-------|
| `400` | `{ "error": "Valid year and month (1-12) are required" }` | Missing/invalid year or month |
| `500` | `{ "error": "Failed to generate rota" }` | Unexpected generation/DB error |

> **Note:** regenerating an existing month **replaces** its rotas (upsert on
> `year+month+role`) and resets them to draft — manual edits and publish
> status are lost.

---

### `GET /api/rota?year=&month=&role=` 🔒 director
Returns one saved rota (draft or published) for review/editing.

**Query params:** `year`, `month` (required); `role` (optional, defaults to `Driver`).

**Response `200`:** a single Roster document (see `database-schema.md`) —
`roster`, `summary`, `slotMap`, `status`, `publishedAt`, etc.

**Errors:**
| Status | Body | Cause |
|--------|------|-------|
| `400` | `{ "error": "Valid year and month (1-12) are required" }` | Missing/invalid year or month |
| `404` | `{ "error": "No rota generated for that month yet" }` | Never generated |

---

### `PUT /api/rota/cell` 🔒 director
Sets a single cell. Recalculates the summary and **flips the rota back to
draft** (any edit un-publishes).

**Request:**
```json
{ "year": 2026, "month": 7, "role": "Driver", "date": "2026-07-15", "slot": "D3", "value": "L" }
```
`value` must be one of `"W"`, `"PH"`, `"L"`, or `""` (off). `slot` must match `D1`–`D9`.

**Response `200`:** the updated Roster document.

**Errors:**
| Status | Body | Cause |
|--------|------|-------|
| `400` | `{ "error": "year, month, role, date, slot and value are required" }` | Missing field |
| `400` | `{ "error": "Invalid value \"x\" — use W, PH, L or empty (off)" }` | Bad cell value |
| `400` | `{ "error": "No rota generated for that month" }` | Month not generated |
| `400` | `{ "error": "Date … is not in this rota" }` / `{ "error": "Invalid slot \"…\"" }` | Bad date or slot |

---

### `POST /api/rota/publish` 🔒 director
Publishes **all** rotas for the month (Driver + Paramedic together) so staff
can see them.

**Request:** `{ "year": 2026, "month": 7 }`

**Response `200`:**
```json
{ "message": "Schedule for 2026-7 published.", "published": 2 }
```

**Errors:**
| Status | Body | Cause |
|--------|------|-------|
| `400` | `{ "error": "Valid year and month (1-12) are required" }` | Missing/invalid year or month |
| `400` | `{ "error": "No rota generated for that month yet" }` | Nothing to publish |

---

### `GET /api/rota/my?year=&month=` 🔒 staff
The logged-in staff member's own month, from the **published** rota only.
Uses the token's `staffId` — no way to request another person's schedule.

**Query params:** `year`, `month` (required).

**Response `200`:**
```json
{
  "year": 2026, "month": 7, "role": "Driver", "slot": "D3",
  "ambulance": "AMB-03",
  "partner": { "name": "Kumar Raj", "role": "Paramedic" },
  "publishedAt": "2026-07-01T09:00:00.000Z",
  "days": [
    { "date": "2026-07-01", "day": "Wed", "status": "work",
      "shift": { "type": "Morning", "start": "08:00", "end": "20:00" },
      "ambulance": "AMB-03", "partner": { "name": "Kumar Raj", "role": "Paramedic" } },
    { "date": "2026-07-05", "day": "Sun", "status": "rest" },
    { "date": "2026-07-10", "day": "Fri", "status": "leave" }
  ]
}
```
Each day's `status` is one of `work`, `ph`, `leave`, or `rest`.

**Errors:**
| Status | Body | Cause |
|--------|------|-------|
| `400` | `{ "error": "Valid year and month (1-12) are required" }` | Missing/invalid year or month |
| `403` | `{ "error": "No staff record linked to this account" }` | Token has no `staffId` |
| `403` | `{ "error": "Schedule not published yet" }` | Month only in draft |
| `404` | `{ "error": "Staff record not found" }` | `staffId` not in DB |
| `404` | `{ "error": "You are not assigned in this month's rota" }` | Not mapped to a slot |

---

### `GET /api/rota/csv?year=&month=&role=` 🔒 director
Downloads the rota grid + summary as CSV, with slot columns labelled by staff
name, e.g. `D1 (Marcus Ho)`.

**Query params:** `year`, `month` (required); `role` (optional, defaults `Driver`).

**Response `200`:** `text/csv`, `Content-Disposition: attachment; filename=rota-driver-2026-7.csv`

**Errors:** `400` (bad year/month) · `404` `{ "error": "No rota generated for that month yet" }`.

---

### `POST /api/rota/query-ai` 🔒 director
Optional LLM analysis of a generated rota via OpenRouter.

**Request:**
```json
{ "year": 2026, "month": 7, "role": "Driver", "question": "Who works the most weekends?" }
```
(`role` optional, defaults `Driver`.)

**Response `200`:** `{ "answer": "…natural-language analysis with counts…" }`

**Errors:**
| Status | Body | Cause |
|--------|------|-------|
| `400` | `{ "error": "year, month and question are required" }` | Missing field |
| `404` | `{ "error": "No rota generated for that month yet" }` | Month not generated |
| `500` | `{ "error": "AI query unavailable: OPENROUTER_API_KEY is not set in .env" }` | Key not configured |
| `500` | `{ "error": "AI query failed: HTTP … " }` | Upstream OpenRouter error |

**Environment variables:** `OPENROUTER_API_KEY` (required for this endpoint
only), `AI_MODEL` (optional, defaults to `openai/gpt-oss-120b:free`). The rest
of the rota feature works without either.

---

## Error Code Summary (rota routes)

| Status | Meaning | When |
|--------|---------|------|
| `400` | Bad Request | Missing/invalid year, month, cell value, slot, or date; nothing to publish |
| `401` | Unauthorized | Missing/invalid/expired token |
| `403` | Forbidden | Staff token on a director-only route; draft not yet published on `/my` |
| `404` | Not Found | Rota for that month not generated, or staff not assigned |
| `500` | Server Error | Generation failure, or AI key missing / upstream AI error |
