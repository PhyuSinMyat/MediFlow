# Frontend Test Cases — Phyu Sin Myat

## Test File

`leave-type-management.test.js`

## How to Run

```bash
cd frontend
npm install
npm test
```

Uses Vitest. These are mirrored copies of pure helper functions extracted from the
Leave Type Management feature (`frontend/src/LeaveTypeManagement/*`) — same convention
as Bhargavi Venkatesh's `paramedic-portal.test.js` — so they're tested directly with no
React render/DOM dependency.

---

## Test Cases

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

---

## Result

All 25 tests pass — `npm test` (Vitest), most recently: `Test Files 1 passed (1)`, `Tests 25 passed (25)`.
Runs alongside `Bhargavi Venkatesh/paramedic-portal.test.js` with no conflicts (36/36 passing across the full frontend suite).
