# Frontend Test Cases — Phyu Sin Myat

## Test Files

- `leave-type-management.test.js`
- `staff-leave-affected-shifts.test.js`

## How to Run

```bash
cd frontend
npm install
npm test
```

Uses Vitest. These are mirrored copies of pure helper functions extracted from the
Leave Type Management feature (`frontend/src/LeaveTypeManagement/*`) and the Staff
Leave Management feature (`frontend/src/StaffLeave/StaffLeaveTab.jsx`) — same convention
as Bhargavi Venkatesh's `paramedic-portal.test.js` — so they're tested directly with no
React render/DOM dependency.

---

## `leave-type-management.test.js`

| # | Test Case | What is Being Tested | Expected Outcome |
|---|-----------|-----------------------|--------------------|
| 1 | `identityColorFor` returns the same colour for the same name every time | Deterministic hash-to-palette mapping used for the table's identity avatars | Two calls with the same name return an identical colour |
| 2 | `identityColorFor` only ever returns a colour from the fixed palette | Hash result is always taken `% palette.length` | Result is always one of the 6 defined `IDENTITY_COLORS` |
| 3 | `identityColorFor` gives different names different colours | Basic collision sanity check for two real leave-type names | `"Annual Leave"` and `"Medical Leave"` map to different colours |
| 4 | `initialsFor` takes the first letter of each word, uppercased | Table avatar initials generation | `"Annual Leave"` → `"AL"`, `"medical leave"` → `"ML"` |
| 5 | `initialsFor` caps at 2 letters for a 3+ word name | Truncation rule | `"Compassionate Family Leave"` → `"CF"` |
| 6 | `initialsFor` handles a single-word name | Single-word edge case | `"Sabbatical"` → `"S"` |
| 7 | `initialsFor` falls back to `"LT"` for an empty or whitespace-only name | Fallback when no real letters exist | `""` and `"   "` both → `"LT"` |
| 8 | `activityLabel` labels a Disabled type as `"disabled"`, regardless of release status | Recent Activity feed label priority (Disabled wins even if Released) | Both `Released+Disabled` and `Draft+Disabled` → `"disabled"` |
| 9 | `activityLabel` labels a Released+Enabled type as `"released"` | Second-priority label | `"released"` |
| 10 | `activityLabel` labels a Draft+Enabled type as `"updated"` | Fallback label | `"updated"` |
| 11 | `relativeTime` returns `"just now"` for a few seconds ago | Lower bound of the "just now" bucket | 5 seconds ago → `"just now"` |
| 12 | `relativeTime` uses singular `"min"` for exactly one minute ago | Singular/plural boundary | 60s ago → `"1 min ago"` |
| 13 | `relativeTime` uses plural `"mins"` for multi-minute gaps | Plural form | 10 min ago → `"10 mins ago"` |
| 14 | `relativeTime` switches to hours once past 60 minutes | Unit escalation | 3 hours ago → `"3 hrs ago"` |
| 15 | `relativeTime` switches to days once past 24 hours | Unit escalation | 2 days ago → `"2 days ago"` |
| 16 | `relativeTime` returns an empty string for a missing timestamp | Guard clause for `null`/`undefined` | Both → `""` |
| 17 | `accessWarning` warns that a Draft type stays hidden, regardless of its availability toggle | Draft always wins the warning, even if Enabled | Both `Draft+Enabled` and `Draft+Disabled` match `/hidden from staff until released/` |
| 18 | `accessWarning` warns that a Released+Disabled type is unavailable for new requests | Second warning condition | Matches `/unavailable for new requests/` |
| 19 | `accessWarning` returns no warning for a fully live Released+Enabled type | No false-positive warning on the fully-live state | `null` |
| 20 | `matchesFilter` matches by name, case-insensitively | Search box behaviour | `"medical"` and `"MEDICAL"` both match "Medical Leave"; `"training"` doesn't |
| 21 | `matchesFilter` also matches against the description text | Search isn't name-only | `"MC required"` matches on description |
| 22 | `matchesFilter` — the "released" filter excludes Draft types | Filter chip semantics | Released type included, Draft type excluded |
| 23 | `matchesFilter` — the "draft" filter only matches Draft types | Filter chip semantics | Draft type included, Released type excluded |
| 24 | `matchesFilter` — the "disabled" filter reads `enabledStatus`, independent of `releaseStatus` | Filter chip reads the correct field | A Released-but-Disabled type is included |
| 25 | `matchesFilter` combines search and filter with AND semantics | Search and filter chip apply together, not either/or | A Disabled type matching the "disabled" filter is still excluded if the search term doesn't match |

## `staff-leave-affected-shifts.test.js`

Covers tonight's Apply Leave form changes: multi-day "Affected Shift(s)" derivation, the
"Manage affected shifts" multi-select, MC/document upload gating, and real leave-type-name
labels (`frontend/src/StaffLeave/StaffLeaveTab.jsx`).

| # | Test Case | What is Being Tested | Expected Outcome |
|---|-----------|-----------------------|--------------------|
| 1 | `datesInRange` returns every date for a multi-day range | Inclusive start/end date-range expansion | `2026-07-13`→`2026-07-16` yields all 4 dates |
| 2 | `datesInRange` returns a single date when start and end are the same day | Single-day edge case | `2026-07-13`/`2026-07-13` → `["2026-07-13"]` |
| 3 | `datesInRange` returns an empty array when either date is missing | Guard clause for an incomplete range | Missing start or end → `[]` |
| 4 | `datesInRange` returns an empty array when the end date is before the start | Guard against a reversed range | `[]` |
| 5 | `datesInRange` correctly spans a month boundary | Date arithmetic doesn't break across months | `2026-07-30`→`2026-08-02` yields all 4 dates across Jul/Aug |
| 6 | `computeRangeShiftDates` filters out non-"work" days within the range | Only real rostered work days count as "affected" | A `rest` day inside the range is excluded |
| 7 | `computeRangeShiftDates` returns an empty array when no day in range is a work day | All-rest-day range | `[]` |
| 8 | `computeRangeShiftDates` returns a single date for a one-day work-day range | Single-day happy path | `["2026-07-13"]` |
| 9 | `computeRangeShiftDates` treats a date with no rota entry as not affected | Missing rota data defaults to "not affected", not a crash | `[]` |
| 10 | `toggleShiftDate` unchecking a date removes just that one from the default full selection | Multi-select deselect | Result excludes only the toggled date |
| 11 | `toggleShiftDate` re-checking a previously-unchecked date restores the original selection | Multi-select re-select | Round-trip toggle returns the original array |
| 12 | `toggleShiftDate` never returns a date outside the current range | Stale/out-of-range dates can never leak into the result | A stale `2026-08-01` is dropped even though it was in the input |
| 13 | `toggleShiftDate` toggling the same date twice returns the original selection | Idempotent double-toggle | Result equals the untouched `rangeShiftDates` |
| 14 | `showsDocumentStep` shows the upload step when the selected type requires a document | Step-5 upload section gating | `true` for `requiresDoc: true` |
| 15 | `showsDocumentStep` hides the upload step when the selected type does not require a document | Same gating, opposite case | `false` for `requiresDoc: false` |
| 16 | `showsDocumentStep` hides the upload step when no leave type is selected yet | Guard clause for `null` | `false` |
| 17 | `requestTypeLabel` shows "Annual Leave", not "Planned Leave" | Regression guard — real name replaces the old custom relabeling | `"Annual Leave"` |
| 18 | `requestTypeLabel` shows "Medical Leave", not "Medical Certificate (MC)" | Same regression guard | `"Medical Leave"` |
| 19 | `requestTypeLabel` shows "Emergency Leave", not "Urgent Leave" | Same regression guard | `"Emergency Leave"` |
| 20 | `requestTypeLabel` shows a brand-new admin-created type exactly as named | No hand-authored override needed for a custom type | `"Compassionate Leave"` |

---

## Result

All 56 tests pass across the full frontend suite — `npm test` (Vitest), most recently:
`Test Files 3 passed (3)`, `Tests 56 passed (56)`
(11 `Bhargavi Venkatesh/paramedic-portal.test.js` + 25 `leave-type-management.test.js` +
20 `staff-leave-affected-shifts.test.js`).
