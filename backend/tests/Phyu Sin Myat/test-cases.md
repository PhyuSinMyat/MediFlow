# Backend Test Cases — Phyu Sin Myat

## Test Files

- `leave-type-api.test.js` — Leave Type Management (admin-configurable leave-type catalog)
- `leave-coverage-status.test.js` — Leave Coverage Status (post-approval replacement tracking)
- `leave-catalog-integration.test.js` — live LeaveType catalog as the single source of truth for
  leave-balance entitlement (`leaveBalanceService.js`) and the WhatsApp bot's dynamic leave-type
  step (`botService.js`)

## How to Run

```bash
cd backend
npm run dev          # in a separate terminal — leave-type-api.test.js / leave-coverage-status.test.js are live integration tests
node --test "tests/Phyu Sin Myat/leave-type-api.test.js" "tests/Phyu Sin Myat/leave-coverage-status.test.js" "tests/Phyu Sin Myat/leave-catalog-integration.test.js"
```

Uses Node's built-in test runner (`node:test`) — no extra dependencies required.
All three files are fully self-contained (their own login setup, and `leave-type-api.test.js`
opens its own direct MongoDB connection for one assertion), so any file can also be run
completely on its own. `leave-catalog-integration.test.js` does NOT need `npm run dev` running —
it connects straight to its own throwaway in-memory MongoDB (same convention as
`Bhargavi Venkatesh/leave-impact.test.js`), never the real backend or database.

---

## `leave-type-api.test.js`

Covers all 4 named scenarios from the Leave Type Management spec, plus validation and
soft-delete behaviour.

| # | Test Case | What is Being Tested | Expected Outcome |
|---|-----------|----------------------|-------------------|
| 1 | Staff cannot create a leave type | Role gate on `POST /api/leave-types` | `403 Forbidden` |
| 2 | Creates a leave type as Draft + Enabled *(Scenario 1)* | Happy-path creation with the default admin-configuring state | `200`, response echoes the submitted fields plus a server-generated `id` starting with `LT-` |
| 3 | Rejects creation with a missing required field | `validateBody` required-field check (`name`) | `400`, error message matches `/required/i` |
| 4 | Rejects an invalid `releaseStatus` value | Enum validation (`Draft`/`Released` only) | `400`, error message matches `/one of/i` |
| 5 | Rejects creating a duplicate name | Uniqueness check on `name` | `400`, error message matches `/already exists/i` |
| 6 | Draft is invisible to staff, visible to the director *(Scenario 1, continued)* | Role-scoped `GET /api/leave-types` filtering | Staff's list excludes the Draft type; director's list includes it |
| 7 | Draft → Released makes it immediately visible to staff *(Scenario 2)* | Visibility recomputed fresh on every request, not cached | After the `PUT`, staff's next `GET` includes the type |
| 8 | Enabled → Disabled hides it from staff; `releaseStatus` untouched *(Scenario 3)* | The two statuses are independent — disabling doesn't revert release status | Staff's list excludes it; director still sees it; `releaseStatus` stays `"Released"` |
| 9 | Updates other editable fields (name, description, maxDays, requiresDocument) | Full-record `PUT` applies every field, not just status | `200`, response reflects every updated field |
| 10 | DELETE is a soft delete — record remains, `enabledStatus` becomes `Disabled` *(Scenario 4)* | Soft-delete side effects on `DELETE /api/leave-types/:id` | `200`, message matches `/deleted/i` |
| 11 | 404s reading the now-soft-deleted leave type via the API | Soft-deleted records are excluded from `GET /:id` | `404` |
| 12 | The soft-deleted document still physically exists in MongoDB with `deletedAt` set | Confirms *soft* delete via a direct MongoDB read (not just the API's view) | Document exists, `deletedAt` is set, `enabledStatus` is `"Disabled"` |

## `leave-coverage-status.test.js`

Splits into pure-logic unit tests (the confirmation guard, no server needed) and live
integration tests against the running backend (error paths only — see the file's own
comment for why the success path isn't automated).

| # | Test Case | What is Being Tested | Expected Outcome |
|---|-----------|----------------------|-------------------|
| 1 | Rejects a pending (not yet approved) request | `confirmCoverage` guard: only `approved` requests are eligible | `{ valid: false }`, error matches `/approved/i` |
| 2 | Rejects a rejected request | Same guard, opposite terminal state | `{ valid: false }` |
| 3 | Rejects confirming coverage twice | Guard against re-confirming an already-`arranged` request | `{ valid: false }`, error matches `/already/i` |
| 4 | Accepts an approved request whose coverage is still pending | The one valid transition | `{ valid: true }` |
| 5 | 404s confirming coverage on a non-existent leave request | `POST /api/leave/:id/coverage` on an unknown id | `404`, `{ error: "Not found" }` |
| 6 | Staff cannot confirm coverage | Role gate (`requireRole("director")`) | `403` |

## `leave-catalog-integration.test.js`

Regression coverage for tonight's fix: leave-balance entitlement and the WhatsApp bot's
leave-type question both now read the live, admin-configurable `LeaveType` catalog
(`maxDays`, `releaseStatus`, `enabledStatus`) instead of a hardcoded policy object /
hardcoded whitelist that could silently drift from what the Leave Type Management screen
actually shows. Runs against a throwaway in-memory MongoDB — no live server needed.

| # | Test Case | What is Being Tested | Expected Outcome |
|---|-----------|----------------------|-------------------|
| 1 | `getActiveLeaveTypes` excludes Draft, Disabled, and soft-deleted types | The "visible/usable to staff" filter (`releaseStatus:"Released"`, `enabledStatus:"Enabled"`, `deletedAt:null`) | Only the fully-live type is returned |
| 2 | `computeLeaveBalance` reflects the real admin-configured `maxDays`, not a hardcoded policy number | Regression guard — old code gave Medical Leave a hardcoded 60-day cap regardless of admin config | `entitlementDays` equals the live `maxDays` (13), never 60 |
| 3 | `computeLeaveBalance` sums `usedDays` only from approved requests within the queried year | Year-boundary filtering on parsed leave dates | A 2026 request is excluded when querying 2027; only the 3 in-year days count |
| 4 | `computeLeaveBalance` never counts a still-pending request as used | Only `status:"approved"` requests count toward usage | `usedDays: 0` for a pending request |
| 5 | `computeLeaveBalance` returns `remainingDays: null` for an uncapped type, even with real usage | `maxDays: null` means "unlimited", never computed against | `entitlementDays`/`remainingDays` both `null`; `usedDays` still accurate |
| 6 | `computeLeaveBalance` still includes a leave type the staff member has never taken | One row per active `LeaveType`, not just types with existing requests | `usedDays: 0`, `remainingDays` equals the full entitlement |
| 7 | `checkLeaveTypeLimit` rejects a request exceeding the real admin-configured cap | Enforcement uses the live `maxDays`, not the old hardcoded policy | `{ allowed: false }`, error mentions the real "13-day 2027 entitlement" |
| 8 | `checkLeaveTypeLimit` allows a request exactly matching remaining capacity | Boundary case — requested days equal remaining days | `{ allowed: true }` |
| 9 | `checkLeaveTypeLimit` warns (but still allows) near the low-balance threshold | Non-blocking warning when very little balance would remain | `{ allowed: true }`, warning mentions "only 3 day(s) will be left" |
| 10 | `checkLeaveTypeLimit` never limits an uncapped type | `maxDays: null` skips enforcement entirely, regardless of days requested | `{ allowed: true, warning: null }` even for a 30-day request |
| 11 | `checkLeaveTypeLimit` does not enforce a limit for a type that isn't currently active | Draft/Disabled/unknown types have no live `maxDays` to check against | `{ allowed: true }` |
| 12 | Bot's `ask()` lists every currently active leave type by name | `leaveTypePrompt()` builds its prompt from the live catalog, not a hardcoded list | Prompt text includes both seeded type names |
| 13 | Bot's `ask()` adds a known alias hint only for types that have one | Alias hints (`(or AL)`) are a display convenience, not required | Shows `(or AL)` for Annual Leave, no `(or ...)` for a custom type with no alias |
| 14 | Bot's `validate()`/`clean()` resolve a known alias case-insensitively | `resolveLeaveType()` alias lookup (`mc`, `MC`, `Mc` all work) | Both resolve to the canonical `"Medical Leave"` |
| 15 | Bot's `validate()`/`clean()` resolve the full type name in a different case | Case-insensitive exact-name matching against the live catalog | `"annual leave"` resolves to `"Annual Leave"` |
| 16 | Bot rejects an unknown leave type, listing active choices in the error | Regression guard — the old hardcoded whitelist never reflected the real catalog | Error message includes the currently active type names |
| 17 | Bot rejects a Draft (not-yet-released) type even when typed exactly | The bot must never expose a type before it's released, even by exact name | Validation fails — the type simply isn't in `getActiveLeaveTypes()` |

---

## Result

All 35 tests pass — verified against the live backend + a throwaway in-memory MongoDB
(`node --test`), most recently: `tests 35, pass 35, fail 0`.
