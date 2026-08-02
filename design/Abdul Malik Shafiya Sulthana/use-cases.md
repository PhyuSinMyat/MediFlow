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
1. Director selects a year and month (optionally adjusting the weekend rest days for that month first — see UC-R09) and submits.
2. Frontend calls `POST /api/rota/generate` with `{ year, month }`.
3. Backend runs the rotation logic once and produces **two** draft rotas for the month — one for **Drivers**, one for **Paramedics** — using the same rules: weekday working, weekend group rotation, the **configurable weekend rest-day policy** in force for that month (UC-R09), and **public-holiday allocation from automatically-fetched holidays** (UC-R10).
4. Each rota's 9 generic slots (D1–D9) are mapped onto real staff of that role, taken from the Staff collection in stable ID order.
5. Approved leave for that month is overlaid: anyone on leave is marked `L` and cannot hold a shift that day (see UC-R06).
6. Both rotas are saved with status **draft** and returned to the Director for review.

**Edge Cases / Alternative Flows:**
- Missing or invalid year/month (month outside 1–12) → `400`, "Valid year and month (1-12) are required."
- Regenerating a month that was already generated **replaces** the existing rotas and resets them to draft (any prior manual edits or publish status are discarded — this is a deliberate upsert).
- If fewer than 9 staff exist for a role, the unfilled slots keep their generic `D`-label and simply show no name — this is later surfaced as a **Missing Staff** issue (UC-R12).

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
1. Frontend first calls `GET /api/rota/validate` and shows the **Constraint Validation** dialog (UC-R12). Publishing is only offered when every check passes (or the Director explicitly overrides).
2. On confirm, frontend calls `POST /api/rota/publish` with `{ year, month }`.
3. Backend re-runs the same validation as a gate. If it fails and `force` is not set, it returns `409` with the failing checks. Otherwise it marks **every** rota for that month (Driver + Paramedic together) as **published**, stamping `publishedAt`/`publishedBy`, and captures a `publishedSnapshot` of each rota (so later draft edits can be diffed against what staff last saw).
4. From this point, staff can see their own schedule (UC-R05). The status badge shows PUBLISHED only when the month is published.

**Edge Cases:**
- Publishing a month that was never generated → `400`, "No rota generated for that month yet."
- Validation fails and no override → `409` with `{ error, validation }`; the Director resolves the issues or clicks **Publish Anyway** (logged as an override).
- Any later cell edit (UC-R03) knocks the month back to draft and requires re-publishing. The **Unpublish** action (UC-R11) does this deliberately.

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

---

## UC-R09: Configure Weekend Rest Days (Director)

**Actor:** Operations Director
**Trigger:** From the Auto-Scheduler (before generating) or the Monthly Schedule edit view, the Director opens the rest-day picker.

**Main Flow:**
1. A crew that works a weekend (Sat + Sun) gets surrounding weekdays off in return. The picker shows a **12-day strip** — `M T W T F [Sat Sun] M T W T F` — with the weekend pinned as WORK; the Director clicks the days that should be rest days (they turn purple).
2. Each rest day is stored as an **offset** from the worked Saturday (Friday-before = −1, Monday-after = +2, …). The default is Friday-before + Monday-after — the original rota rule.
3. Frontend calls `PUT /api/rota/rest-policy` with `{ effectiveFrom: "YYYY-MM", offsets: [...] }`.
4. The policy is saved with an **effective month**, keeping a history of changes. Generating any month uses the most recent policy effective on or before it (else the default).

**Edge Cases:**
- The current month (and earlier) is **locked** — its schedule is already live: `PUT` for `effectiveFrom <= current month` → `400`. The UI defaults the picker to the next editable month and greys out locked months.
- Offsets for the worked weekend (Sat = 0, Sun = +1) or outside the two weeks are ignored on save.
- Saving a policy does **not** rewrite already-generated months — the Director regenerates the affected month to apply it.

---

## UC-R10: Automatic Public Holidays (System)

**Actor:** System (during generation)
**Trigger:** A rota is generated for a year whose holidays haven't been cached yet.

**Main Flow:**
1. The first time a year is needed, the system fetches that year's Singapore public holidays from a public holiday API and caches them in the `holidays` collection (source `"api"`).
2. Generation reads the cached set and allocates public-holiday days off across the crew groups (flexible Tue/Wed/Thu allocation, plus a standby-slot rule).
3. The Director can also view/refresh holidays via `GET /api/rota/holidays?year=&refresh=1`.

**Edge Cases:**
- If the live fetch fails (e.g. offline), the system falls back to the bundled `holidays.json` and caches that (source `"fallback"`), so generation is always deterministic.
- No hand-maintained holiday list is required in normal operation.

---

## UC-R11: Unpublish a Month (Director)

**Actor:** Operations Director
**Trigger:** Director needs to pull a published schedule back out of staff view.

**Main Flow:**
1. On a published month the Publish button is replaced by **Unpublish**.
2. Frontend calls `POST /api/rota/unpublish` with `{ year, month }`.
3. Backend flips every rota for that month back to **draft** and clears `publishedAt`/`publishedBy`; staff can no longer see it. The change is logged to the decision history.

**Edge Cases:**
- No published schedule for the month → `400`, "No published schedule to unpublish for that month."

---

## UC-R12: Constraint Validation & Smart Conflict Detection

**Actor:** System / Operations Director
**Trigger:** Before publishing (validation), or when the Director clicks **Scan for Conflicts**.

**Main Flow:**
1. The pre-publish **Constraint Validation Engine** (`GET /api/rota/validate`) re-derives the same hazard classes the conflict scan detects — Driver/Paramedic assigned, leave respected, no duplicate shifts, weekly hours under the limit, ambulance operational — and returns a pass/fail per check with a score.
2. The **conflict scan** (`POST /api/conflicts/scan`) writes detected issues as Conflict records for the Conflict Intelligence Center: **Missing Staff** (a slot rostered to work with nobody assigned, or an assigned person no longer in the database), **Double Booking** (rostered while on approved leave, or the same person crewing two ambulances), **Understaffed Crew** (an ambulance missing one paired role), and **Overtime Breach**.
3. Both surfaces use the **same "future days only" scope** — a problem on a day that has already passed is not actionable, so neither the validator nor the scan flags it. This keeps the publish gate and the conflict scan from disagreeing.

**Edge Cases:**
- Validation fails but the Director chooses **Publish Anyway** → publishes with `force: true`, logged as an override.
- A leave-caused gap that already has a substitute assigned is still logged by the scan for visibility, but does not block publishing.

---

## UC-R13: Edit Assignments, One-off Shifts & Discard Changes (Director)

**Actor:** Operations Director
**Trigger:** Director edits the schedule in the Role Grid.

**Main Flow:**
1. **Reassign a slot for the month** — `PUT /api/rota/slot` `{ …, slot, staffId }` changes who fills an ambulance slot for the whole month.
2. **One-off shift for a single day** — `PUT /api/rota/shift` `{ …, date, slot, staffId }` adds a cover for just that date (`PUT /api/rota/shift/clear` removes it) without touching any other day.
3. **Discard changes** — entering edit mode snapshots the schedule; `PUT /api/rota/restore` reverts every edit made in the session, restoring the snapshot exactly (including bringing back a published version if one was edited).
4. Any edit knocks the month back to **draft**; while a draft, a diff panel shows what changed since it was last published.

**Edge Cases:**
- Reassigning someone already holding another slot is deliberately allowed — the conflict scan (UC-R12) catches the resulting double-booking rather than blocking it up front.
- Invalid `slot` (outside `D1`–`D9`), a `date` not in the month, or an unknown `staffId` → `400`/`404` with the specific reason.
