# Backend Test Cases — Auto-Rota & Monthly Scheduling

**Author:** Abdul Malik Shafiya Sulthana
**Feature:** Auto-Scheduler / Monthly Schedule (rota)
**Runner:** Node's built-in test runner (`node --test`) with `assert/strict`.
**Run:** `npm test` (whole team) or `npm run test:unit` (unit suites, no running server needed).

Two kinds of suites:
- **Pure** (`rota-generation.test.js`) — deterministic logic, no database.
- **DB-backed** (`rest-policy.test.js`, `roster-validation.test.js`) — run against an
  in-memory MongoDB (`mongodb-memory-server`); `MONGODB_URI` is cleared so the
  real Atlas database is never touched.

---

## `rota-generation.test.js` — generation logic (25 assertions)

### rotaUtils — date & group helpers
| # | Test | Expected outcome |
|---|------|------------------|
| 1 | `getDayName` for known dates | `1 Jul 2026 → "Wed"`, `11 Jul 2026 → "Sat"` |
| 2 | `getWorkingGroup` cycles 1–4 by ISO week | `1→1, 4→4, 5→1 (wraps), 6→2` |
| 3 | `getGroupMembers` pairs slots | `1→[1,2]`, `4→[7,8]`, `5→[]` (no such group) |
| 4 | `getISOWeek` for a known date | `1 Jul 2026 → 27` |

### rotaService — ambulance & shift helpers
| # | Test | Expected outcome |
|---|------|------------------|
| 5 | `ambulanceForSlot` maps slot → unit | `1→"AMB-01"`, `9→"AMB-09"` |
| 6 | `shiftForDate` is the fixed day shift | `{ start: "08:00", end: "18:00" }` |

### generateRoster — shape & weekday working
| # | Test | Expected outcome |
|---|------|------------------|
| 7 | One row per day, all 9 slots present | July → 31 rows, each row has `D1`…`D9` |
| 8 | Normal weekday is working for every slot | `1 Jul 2026` → all slots `"W"` |

### generateRoster — weekend rest days
| # | Test | Expected outcome |
|---|------|------------------|
| 9 | Default policy (Fri-before + Mon-after) | Weekend crew (D7) works Sat/Sun, rests `10 Jul` (Fri) + `13 Jul` (Mon) |
| 10 | Custom policy (Mon+Tue after) | Crew rests `13 Jul` (Mon) + `14 Jul` (Tue); Fri `10 Jul` becomes a work day |

### calculateSummary / calculateFullSummary
| # | Test | Expected outcome |
|---|------|------------------|
| 11 | Counts working vs off days per slot | `workingDays` / `offDays` correct |
| 12 | Full summary also counts PH + leave | `phDays` and `leaveDays` counted separately |

### rotaHolidayService — public-holiday allocation
| # | Test | Expected outcome |
|---|------|------------------|
| 13 | No holidays → no PH cells | Zero `"PH"` cells in the roster |
| 14 | One holiday → group-1 off on 1st Tuesday | `D1`/`D2` on `7 Jul 2026` become `"PH"` |

### rotaLeaveDates — parseLeaveDates
| # | Test | Expected outcome |
|---|------|------------------|
| 15 | Single `"10 Jul 2026"` | `["2026-07-10"]` |
| 16 | ISO date `"2026-07-10"` | `["2026-07-10"]` |
| 17 | Range `"10-12 Jul 2026"` | 3 consecutive dates |
| 18 | ISO range with `to` | `2026-07-10 … 2026-07-12` |
| 19 | Unparseable / empty string | `[]` |

### restPolicyService — offset helpers (pure)
| # | Test | Expected outcome |
|---|------|------------------|
| 20 | Default offsets | `[-1, 2]` (Friday-before + Monday-after) |
| 21 | `offsetLabel` names day + side | `-1→"Friday (before weekend)"`, `2→"Monday (after weekend)"`, `6→"Friday (after weekend)"` |
| 22 | `offsetsToPolicy` drops weekend + invalid offsets | `[0,1,7,-1,2,-1] → [-1,2]` |
| 23 | `offsetsToPolicy` orders + labels | `[3,-2] → [-2,3]` with matching labels |
| 24 | `VALID_REST_OFFSETS` excludes worked weekend | never contains `0` or `1` |
| 25 | `nextMonthKey` valid + after current | matches `YYYY-MM`, `> currentMonthKey()` |

---

## `rest-policy.test.js` — flexible rest-day policy (9 assertions, DB-backed)

### setPolicy — future-month lock
| # | Test | Expected outcome |
|---|------|------------------|
| 1 | Reject a past/current effective month | throws `/future month/` for `2000-01` and the current month |
| 2 | Reject an empty rest-day selection | throws `/at least one rest day/` |
| 3 | Save a future policy, normalizing offsets | `[3,-2,0,1]` stored as `[-2,3]` with correct labels |

### getApplicablePolicy — history-aware lookup
| # | Test | Expected outcome |
|---|------|------------------|
| 4 | No policy set → built-in default | `isDefault: true`, offsets `[-1, 2]` |
| 5 | Most-recent-on-or-before wins | month before any policy → default; Jun policy applies Jun–Aug; Sep policy applies Sep onward |
| 6 | Re-saving same month replaces | one history entry, latest offsets kept |

---

## `roster-validation.test.js` — pre-publish validation ↔ conflict-scan alignment (3 cases, DB-backed)

| # | Test | Expected outcome |
|---|------|------------------|
| 1 | Understaffed ambulance on a **future** day | `ambulanceOperational` fails, `readyToPublish: false` |
| 2 | Same issue on a **past** day | check **passes**, `readyToPublish: true` — matches the conflict scan (past days aren't actionable) |
| 3 | No schedule generated for the month | `readyToPublish: false` with a `blockedReason` |
