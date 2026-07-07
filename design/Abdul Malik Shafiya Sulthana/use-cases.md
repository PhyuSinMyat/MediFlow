# Use Cases — Auto-Rota & Monthly Scheduling

This document covers the **auto-rota / monthly scheduling** feature — the part
of the EFAR platform that generates, edits, publishes, and serves the monthly
crew roster. It reflects the real, running code in
`backend/src/services/rotaService.js`, `backend/src/controllers/rotaController.js`,
and the rota tabs in `frontend/src/App.jsx`.

Two actors appear below:
- **Operations Director** — generates, edits, publishes, exports, and queries rotas.
- **Staff** (Paramedic / Driver / EMT) — views only their own **published** month.

Roster cell values used throughout: `W` = working, `PH` = public holiday (off),
`L` = approved leave (off), empty = rest/off day.

---

## UC-R01: Generate a Monthly Rota (Director)

**Actor:** Operations Director
**Trigger:** Director opens the Monthly Schedule tab, picks a year and month, and clicks **Generate**.

**Main Flow:**
1. Director selects a year and month and submits.
2. Frontend calls `POST /api/rota/generate` with `{ year, month }`.
3. Backend runs the rotation logic once and produces **two** draft rotas for the month — one for **Drivers**, one for **Paramedics** — using the same rules (weekday working, weekend group rotation, public-holiday allocation).
4. Each rota's 9 generic slots (D1–D9) are mapped onto real staff of that role, taken from the Staff collection in stable ID order.
5. Approved leave for that month is overlaid: anyone on leave is marked `L` and cannot hold a shift that day (see UC-R06).
6. Both rotas are saved with status **draft** and returned to the Director for review.

**Edge Cases / Alternative Flows:**
- Missing or invalid year/month (month outside 1–12) → `400`, "Valid year and month (1-12) are required."
- Regenerating a month that was already generated **replaces** the existing rotas and resets them to draft (any prior manual edits or publish status are discarded — this is a deliberate upsert).
- If fewer than 9 staff exist for a role, the unfilled slots keep their generic `D`-label and simply show no name.

---

## UC-R02: View & Review a Draft Rota (Director)

**Actor:** Operations Director
**Trigger:** Director views a generated month.

**Main Flow:**
1. Frontend calls `GET /api/rota?year=…&month=…&role=Driver` (and again for `Paramedic`).
2. System returns the saved rota: the per-day grid, the per-slot summary (working / off / PH / leave day counts), the slot-to-staff map, and the publish status.
3. Director can toggle between a **Calendar view** (a month grid pairing each ambulance's driver and paramedic per day) and the **Role Grid** (the editable per-slot table).

**Edge Cases:**
- Requesting a month that has never been generated → `404`, "No rota generated for that month yet."
- `role` defaults to `Driver` if omitted.

---

## UC-R03: Edit a Rota Cell (Director)

**Actor:** Operations Director
**Trigger:** Director changes one person's status on one day in the Role Grid.

**Main Flow:**
1. Director sets a cell to `W`, `PH`, `L`, or empty (off).
2. Frontend calls `PUT /api/rota/cell` with `{ year, month, role, date, slot, value }`.
3. Backend updates that single cell, recalculates the summary, and — because a published schedule must never silently change under staff — flips the rota back to **draft**.
4. The updated rota is returned.

**Edge Cases:**
- Value other than `W` / `PH` / `L` / empty → `400`, "Invalid value … use W, PH, L or empty (off)."
- A `date` not in the month, or a `slot` outside `D1`–`D9` → `400` with the specific reason.
- Editing a **published** rota is allowed but immediately un-publishes it — the Director must re-publish (UC-R04) for staff to see the change.

---

## UC-R04: Publish the Month (Director)

**Actor:** Operations Director
**Trigger:** Director is satisfied with both draft rotas and clicks **Publish**.

**Main Flow:**
1. Frontend calls `POST /api/rota/publish` with `{ year, month }`.
2. Backend marks **every** rota for that month (Driver + Paramedic together) as **published**, stamping `publishedAt` and `publishedBy`.
3. From this point, staff can see their own schedule (UC-R05). The status badge shows PUBLISHED only when the month is published.

**Edge Cases:**
- Publishing a month that was never generated → `400`, "No rota generated for that month yet."
- Any later cell edit (UC-R03) knocks the month back to draft and requires re-publishing.

---

## UC-R05: View My Monthly Schedule (Staff)

**Actor:** Staff (Paramedic / Driver / EMT)
**Trigger:** Staff opens their Monthly Schedule tab in the self-service portal.

**Main Flow:**
1. Frontend calls `GET /api/rota/my?year=…&month=…` with the logged-in staff token.
2. Backend finds the **published** rota for the staff member's role, locates the slot they're mapped to, and returns their month day-by-day.
3. Each working day is enriched with shift times, ambulance unit (`AMB-0n` for slot `Dn`), and the **paired crew member** — the person in the same slot of the other role's published rota (e.g. Driver D3 + Paramedic D3 crew AMB-03).
4. Days are returned as `work`, `ph`, `leave`, or `rest` so the calendar can colour-code them.

**Edge Cases:**
- The month is only in draft (not published) → `403`, "Schedule not published yet" — staff never see unpublished drafts.
- The account has no linked staff record → `403`, "No staff record linked to this account."
- The staff member isn't mapped to any slot that month → `404`, "You are not assigned in this month's rota."

---

## UC-R06: Automatic Leave Handling

**Actor:** System (during generation)
**Trigger:** A rota is generated (UC-R01) while approved leave requests exist.

**Main Flow:**
1. System loads all `approved` leave requests and matches each to a staff record by normalized phone number.
2. It parses each request's free-text `leaveDates` (e.g. "10 Jul 2026", "10–12 Jul 2026", "2026-07-10") into concrete dates falling within the month.
3. For each staff member on leave, their cell that day is forced to `L` — leave always wins, so they're never assigned a shift.
4. **Weekend coverage:** if the lost shift was a weekend working day, the standby slot (D9) is handed the shift instead, provided D9 is mapped and not also on leave.

**Edge Cases:**
- A leave request whose phone doesn't match any staff record is skipped.
- An unparseable `leaveDates` string is logged and skipped (no dates excluded).

---

## UC-R07: Export a Rota to CSV (Director)

**Actor:** Operations Director
**Trigger:** Director clicks **Export CSV** on a rota.

**Main Flow:**
1. Frontend calls `GET /api/rota/csv?year=…&month=…&role=Driver`.
2. Backend renders the roster grid plus the summary as CSV, labelling each slot column with the mapped staff member's name (e.g. `D1 (Marcus Ho)`), and returns it as a file download.

**Edge Cases:**
- Month never generated → `404`, "No rota generated for that month yet."

---

## UC-R08: Ask the AI About a Rota (Director, optional)

**Actor:** Operations Director
**Trigger:** Director types a question about a generated rota (e.g. "Who works the most weekends?").

**Main Flow:**
1. Frontend calls `POST /api/rota/query-ai` with `{ year, month, role, question }`.
2. Backend sends the full roster data and the question to an OpenRouter LLM with a strict "analyze only the provided data, report exact counts" system prompt, and returns the answer text.

**Edge Cases:**
- `OPENROUTER_API_KEY` not configured → `500`, "AI query unavailable: OPENROUTER_API_KEY is not set in .env." The rest of the rota feature works without it — AI analysis is purely optional.
- Month never generated → `404`.
- Upstream AI/API failure → `500` with the error detail.
