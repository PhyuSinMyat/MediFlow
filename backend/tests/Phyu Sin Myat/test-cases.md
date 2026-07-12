# Backend Test Cases — Phyu Sin Myat

## Test Files

- `leave-type-api.test.js` — Leave Type Management (admin-configurable leave-type catalog)
- `leave-coverage-status.test.js` — Leave Coverage Status (post-approval replacement tracking)

## How to Run

```bash
cd backend
npm run dev          # in a separate terminal — these are live integration tests
node --test "tests/Phyu Sin Myat/leave-type-api.test.js" "tests/Phyu Sin Myat/leave-coverage-status.test.js"
```

Uses Node's built-in test runner (`node:test`) — no extra dependencies required.
Both files are fully self-contained (their own login setup, and `leave-type-api.test.js`
opens its own direct MongoDB connection for one assertion), so either file can also be
run completely on its own.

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

---

## Result

All 18 tests pass — verified against the live backend (`node --test`), most recently:
`tests 18, pass 18, fail 0`.
