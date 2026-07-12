import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'

// ---------------------------------------------------------------------------
// Tests for the coverage-status feature (LeaveRequest.coverageStatus,
// leaveController.confirmCoverage, POST /api/leave/:id/coverage) —
// tracks the replacement-coverage step separately from the approval
// decision itself, once a request is approved.
// ---------------------------------------------------------------------------

// Mirrors leaveController.js's confirmCoverage guard: only an approved
// request can have coverage confirmed, and it can't be confirmed twice.
function validateConfirmCoverage(record) {
  if (record.status !== 'approved') return { valid: false, error: 'Only approved requests can have coverage confirmed.' }
  if (record.coverageStatus === 'arranged') return { valid: false, error: 'Coverage is already marked as arranged.' }
  return { valid: true }
}

describe('validateConfirmCoverage — coverage-confirmation guard', () => {
  it('rejects a pending (not yet approved) request', () => {
    const result = validateConfirmCoverage({ status: 'pending', coverageStatus: 'not_applicable' })
    assert.equal(result.valid, false)
    assert.match(result.error, /approved/i)
  })

  it('rejects a rejected request', () => {
    const result = validateConfirmCoverage({ status: 'rejected', coverageStatus: 'not_applicable' })
    assert.equal(result.valid, false)
  })

  it('rejects confirming coverage twice', () => {
    const result = validateConfirmCoverage({ status: 'approved', coverageStatus: 'arranged' })
    assert.equal(result.valid, false)
    assert.match(result.error, /already/i)
  })

  it('accepts an approved request whose coverage is still pending', () => {
    const result = validateConfirmCoverage({ status: 'approved', coverageStatus: 'pending' })
    assert.equal(result.valid, true)
  })
})

// ---------------------------------------------------------------------------
// Integration tests against the REAL running backend (self-contained login
// setup, same conventions as "Bhargavi Venkatesh/auth-and-api.test.js") —
// error paths only. The success path (an approved request actually having
// its coverage confirmed) sends a real Decision Log entry against a real
// record and is exercised manually rather than as an automated test, to
// avoid mutating a real approved leave request as a side effect of a test run.
// ---------------------------------------------------------------------------

const BASE = 'http://localhost:3001'

async function api(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
  })
  const body = await res.json().catch(() => null)
  return { status: res.status, body }
}

let directorToken
let staffToken

before(async () => {
  const dirLogin = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'director@efar.com.sg', password: 'director123' }),
  })
  assert.equal(dirLogin.status, 200, 'setup: director login must succeed for the rest of this suite to run')
  directorToken = dirLogin.body.token

  const staffLogin = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'kumar.raj@efar.com.sg', password: 'paramedic123' }),
  })
  assert.equal(staffLogin.status, 200, 'setup: staff login must succeed for the rest of this suite to run')
  staffToken = staffLogin.body.token
})

describe('POST /api/leave/:id/coverage (error paths)', () => {
  it('404s confirming coverage on a non-existent leave request', async () => {
    const { status, body } = await api('/api/leave/LR-does-not-exist/coverage', {
      method: 'POST',
      headers: { Authorization: `Bearer ${directorToken}` },
    })
    assert.equal(status, 404)
    assert.equal(body.error, 'Not found')
  })

  it('staff cannot confirm coverage (403)', async () => {
    const { status } = await api('/api/leave/LR-does-not-exist/coverage', {
      method: 'POST',
      headers: { Authorization: `Bearer ${staffToken}` },
    })
    assert.equal(status, 403)
  })
})
