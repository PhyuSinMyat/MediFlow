# Frontend Test Cases — Auto-Rota & Monthly Scheduling

**Author:** Abdul Malik Shafiya Sulthana
**Feature:** Auto-Scheduler / Monthly Schedule (rota) UI
**Runner:** Vitest (`npm test` → `vitest run`).
**File:** `rota-schedule.test.js`

The rota UI's pure helper functions live inside the monolithic `src/App.jsx`, so
(following the team's existing convention in `Bhargavi Venkatesh/paramedic-portal.test.js`)
they are mirrored in the test file with identical logic and tested directly.
No component rendering is needed — these are the deterministic building blocks
behind the schedule views.

---

## `slotLabel` — role-aware slot labels
| # | Test | Expected outcome |
|---|------|------------------|
| 1 | Driver slots | `D1 → "D1"`, `D9 → "D9"` |
| 2 | Paramedic slots (same underlying key) | `D1 → "P1"`, `D3 → "P3"` |

## `REST_STRIP` — the 12-day rest-day picker model
| # | Test | Expected outcome |
|---|------|------------------|
| 3 | 12 days, weekend in the middle | length 12; only offsets `0` and `1` marked as worked |
| 4 | Offsets run in order | `[-5,-4,-3,-2,-1,0,1,2,3,4,5,6]` |

## `offsetLabelClient` — human labels for an offset
| # | Test | Expected outcome |
|---|------|------------------|
| 5 | Before-weekend days | `-1 → "Friday (before weekend)"`, `-5 → "Monday (before weekend)"` |
| 6 | After-weekend days | `2 → "Monday (after weekend)"`, `6 → "Friday (after weekend)"` |

## `toggleOffset` — selecting rest days in the picker
| # | Test | Expected outcome |
|---|------|------------------|
| 7 | Adding keeps the list sorted | `[-1,2] + 3 → [-1,2,3]`; `[2] + -1 → [-1,2]` |
| 8 | Toggling a selected offset removes it | `[-1,2] − 2 → [-1]` |

## `dayHealth` — calendar coverage dots
| # | Test | Expected outcome |
|---|------|------------------|
| 9 | Nothing rostered | `null` (no dot) |
| 10 | Every non-standby ambulance fully crewed | `"full"` (green) |
| 11 | A crew is short a role | `"partial"` (amber) |
| 12 | Someone on leave with no cover | `"risk"` (red) |
| 13 | A standby-only crew doesn't count as a gap | `"full"` |

## `diffRota` — draft-vs-published change detection
| # | Test | Expected outcome |
|---|------|------------------|
| 14 | No published snapshot | `null` |
| 15 | A changed cell | one `cellChange` `{ from: "W", to: "L" }` |
| 16 | A slot reassignment | one `slotChange` `{ from: "Old Driver", to: "New Driver" }` |
| 17 | Draft identical to snapshot | no cell or slot changes |
