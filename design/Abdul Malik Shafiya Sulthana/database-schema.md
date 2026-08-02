# Database Schema — Auto-Rota

**Engine:** MongoDB (Atlas, cloud-hosted) via Mongoose ODM.
**Model in code:** `backend/src/models/Roster.js`.

This documents the collections behind the auto-rota feature:
- **`rosters`** — the saved monthly schedules (main collection).
- **`holidays`** — cached public holidays per year (auto-fetched).
- **`metas`** — a shared key/value store; this feature uses the
  `weekendRestPolicies` key for the flexible rest-day policy history.

The platform's other collections (`users`, `staff`, `shifts`, `leaverequests`,
`emergencybroadcasts`, `sessions`, `sessionhistories`, and the rest of `metas`)
are documented in `../Bhargavi Venkatesh/database-schema.md`. This feature
**reads** from `staff` (to map slots to people) and `leaverequests` (to overlay
approved leave), and **writes** `rosters`, `holidays`, and the rest-policy `metas` key.

---

## Collection: `rosters`

One saved auto-generated monthly rota per `(year, month, role)`. Generating a
month writes two documents: one for `Driver`, one for `Paramedic`.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `_id` | `ObjectId` | Primary key (auto) | Mongo-generated document ID |
| `year` | `Number` | `required` | Calendar year, e.g. `2026` |
| `month` | `Number` | `required` | Month, `1`–`12` |
| `role` | `String` | `required` | `"Driver"` \| `"Paramedic"` (same rotation logic per role) |
| `roster` | `[Mixed]` | `required` | Array of day rows — see shape below |
| `summary` | `Mixed` | `required` | Per-slot day counts — see shape below |
| `slotMap` | `Mixed` | default `{}` | Maps each slot `D1`–`D9` to a real staff member — see below |
| `status` | `String` | default `"draft"`, enum `["draft","published"]` | Staff can only ever see `published` rotas |
| `publishedAt` | `Date` | nullable | Set when published, cleared on any edit / unpublish |
| `publishedBy` | `String` | default `""` | Director id/email who published |
| `publishedSnapshot` | `Mixed` | nullable | `{ roster, slotMap }` captured at publish time, so later draft edits can be diffed against "what staff last saw" |
| `generatedBy` | `String` | default `""` | Director id/email who generated |
| `generatedAt` | `Date` | default now | When (re)generated |

**Indexes:** unique compound index on `(year, month, role)` — so regenerating
a month upserts (replaces) rather than duplicating.

---

### `roster` row shape

One object per day of the month, in date order:

```json
{
  "date": "2026-07-15",
  "day":  "Tue",
  "WOY":  29,
  "D1": "W", "D2": "W", "D3": "L", "D4": "",
  "D5": "PH", "D6": "W", "D7": "W", "D8": "", "D9": "W"
}
```

- `date` — `YYYY-MM-DD`.
- `day` — three-letter day name (`Sun`…`Sat`).
- `WOY` — ISO week-of-year (drives the weekend group rotation). Every working day is the same fixed 08:00–18:00 shift — there is no shift-type alternation.
- `D1`–`D9` — the nine crew slots. Each cell is one of:
  - `"W"` — working
  - `"PH"` — public holiday (off)
  - `"L"` — on approved leave (off)
  - `""` — rest / off day
- `subs` *(optional)* — per-day cover overrides: `{ "D3": { "staffId": "S-012", "name": "Daniel Tan" } }`.
  Written when a leave gap is auto-covered, or by a one-off shift assignment
  (`PUT /api/rota/shift`). The person in `subs[Dn]` is credited as actually
  crewing `AMB-0n` that day.

**Slot semantics:** slots `D1`–`D8` rotate weekend duty in pairs by ISO week
(groups `{D1,D2}`, `{D3,D4}`, `{D5,D6}`, `{D7,D8}` — see
`backend/utils/rotaUtils.js`); `D9` is the **standby** slot that covers weekend
shifts lost to leave (see `applyApprovedLeave` in `rotaService.js`). Slot `Dn`
crews ambulance `AMB-0n`, and the same slot number across the Driver and
Paramedic rotas forms one ambulance crew.

**Weekend rest days** are configurable per month (see the `metas` collection
below): a crew that works a weekend gets surrounding weekdays off, stored as
day-offsets from the worked Saturday (default Friday-before `-1` + Monday-after `+2`).

---

### `summary` shape

Per-slot totals, recomputed on generate and on every cell edit:

```json
{
  "D1": { "workingDays": 21, "offDays": 10, "phDays": 1, "leaveDays": 0 },
  "D2": { "workingDays": 20, "offDays": 11, "phDays": 1, "leaveDays": 0 }
}
```

---

### `slotMap` shape

Maps each generic slot onto a real person from the `staff` collection. Built by
taking staff of the rota's `role`, sorted by `staff.id`, and assigning the first
nine to `D1`–`D9`. Fewer than nine staff → the remaining slots stay unmapped and
keep their generic label in the UI/CSV.

```json
{
  "D1": { "staffId": "S-004", "name": "Marcus Ho",   "phone": "6591234511" },
  "D2": { "staffId": "S-005", "name": "Daniel Tan",  "phone": "6591234512" }
}
```

---

## Collection: `holidays`

Cached public holidays for a whole year, so the rota doesn't depend on a
hand-maintained file. Populated automatically the first time a year is needed
(fetched from a public Singapore holiday API; falls back to the bundled
`holidays.json`), and re-fetchable on demand. Model: `backend/src/models/Holiday.js`.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `year` | `Number` | `required`, unique, indexed | Calendar year, e.g. `2026` |
| `source` | `String` | default `"api"` | `"api"` (live fetch) or `"fallback"` (bundled JSON) |
| `holidays` | `[{ date, name }]` | | `date` = `"YYYY-MM-DD"`, `name` = holiday name |
| `fetchedAt` | `Date` | default now | When the set was fetched/cached |

```json
{ "year": 2026, "source": "api", "fetchedAt": "…",
  "holidays": [ { "date": "2026-08-10", "name": "National Day" } ] }
```

---

## Collection: `metas` — `weekendRestPolicies` key

The shared `metas` key/value store (documented fully in Bhargavi's schema) holds
the flexible **rest-day policy history** under the key `weekendRestPolicies`. The
`value` is an array of policies, each effective from a chosen month; generation
uses the most recent one effective on or before the month being generated.

```json
{
  "key": "weekendRestPolicies",
  "value": [
    { "effectiveFrom": "2026-09",
      "offsets": [-1, 2],
      "labels": ["Friday (before weekend)", "Monday (after weekend)"],
      "setBy": "director@efar.com.sg", "setAt": "…" }
  ]
}
```

- `offsets` — day-offsets from the worked Saturday (`-1` = Friday before, `+2` =
  Monday after, …); the worked weekend (`0`, `+1`) is never a rest day.
- Only **future** months are editable — the current month and earlier are locked.

---

## Relationships

```
Roster.role                    ─≈ Staff.role        (slotMap built from staff of this role)
Roster.slotMap[Dn].staffId     ──> Staff.id          (which person fills each slot)
(generation input) LeaveRequest.status = "approved"  (overlaid onto cells as "L", matched to Staff by phone)
```

These are **soft links** — resolved in application code at generation time, not
enforced foreign keys. The `slotMap` is a snapshot: it stores the staff name at
generation time, so renaming or removing a staff member later does not
retroactively change a rota that's already been generated (this is why a live
migration was run to refresh already-generated July rotas after the staff list
was expanded — see the AI log).

---

## How a rota is built (data flow)

1. **`generateRoster(year, month, restOffsets, holidays)`** — pure logic in
   `rotaService.js` produces the day grid: weekdays working, weekend groups
   rotating by ISO week, the configurable rest-day offsets applied around each
   weekend, plus public-holiday allocation. The offsets come from
   `restPolicyService.getApplicableOffsets` and the holidays from
   `rotaHolidayService.getHolidaysForMonth` (cached `holidays` collection),
   both resolved just before generation.
2. **`buildSlotMap(role)`** — reads `staff` and maps `D1`–`D9`.
3. **`buildLeaveIndex(year, month)`** — reads approved `leaverequests`, matches
   to staff by normalized phone, parses free-text `leaveDates`
   (`rotaLeaveDates.js`) into concrete dates.
4. **`applyApprovedLeave(...)`** — marks leave cells `"L"`; hands lost weekend
   shifts to standby `D9`.
5. The result is upserted into `rosters` as a **draft**.

---

## Sample Document

```js
// db.rosters.insertOne(...)
{
  year: 2026,
  month: 7,
  role: "Driver",
  roster: [
    { date: "2026-07-01", day: "Wed", WOY: 27,
      D1: "W", D2: "W", D3: "W", D4: "W", D5: "W", D6: "W", D7: "W", D8: "W", D9: "W" },
    // … one row per day …
  ],
  summary: {
    D1: { workingDays: 21, offDays: 10, phDays: 1, leaveDays: 0 },
    // … D2 … D9 …
  },
  slotMap: {
    D1: { staffId: "S-004", name: "Marcus Ho", phone: "6591234511" },
    // … D2 … D9 …
  },
  status: "published",
  publishedAt: ISODate("2026-07-01T09:00:00.000Z"),
  publishedBy: "director@efar.com.sg",
  generatedBy: "director@efar.com.sg",
  generatedAt: ISODate("2026-07-01T08:55:00.000Z"),
}
```
