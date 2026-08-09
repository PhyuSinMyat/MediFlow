import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'

// ---------------------------------------------------------------------------
// Integration tests against the REAL running backend (not reimplemented
// logic copies — see leave-api.test.js's comments for why earlier tests in
// this repo mirrored logic instead of importing it: index.js registers
// routes directly on `app` and doesn't export it for isolated testing).
//
// These hit http://localhost:3001 directly, so `npm run dev` (or `npm start`)
// must already be running against a real MongoDB connection before running
// this file. Auth tests are fully safe (no external calls). Staff CRUD tests
// create and then delete their own test record, so they don't pollute real
// data. Leave/emergency mutation tests are intentionally limited to error
// paths (400/404) — the success paths send real WhatsApp messages via the
// Meta Graph API, which would be a non-deterministic, side-effect-laden
// thing to run in an automated test.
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

describe('POST /api/auth/login', () => {
  it('rejects a wrong password', async () => {
    const { status, body } = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'director@efar.com.sg', password: 'wrong-password' }),
    })
    assert.equal(status, 401)
    assert.equal(body.error, 'Invalid email or password')
  })

  it('rejects a non-existent email', async () => {
    const { status, body } = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'nobody@efar.com.sg', password: 'anything' }),
    })
    assert.equal(status, 401)
    assert.equal(body.error, 'Invalid email or password')
  })

  it('rejects a missing password', async () => {
    const { status, body } = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'director@efar.com.sg' }),
    })
    assert.equal(status, 400)
    assert.match(body.error, /required/i)
  })

  it('accepts correct credentials and returns a usable token', async () => {
    const { status, body } = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'director@efar.com.sg', password: 'director123' }),
    })
    assert.equal(status, 200)
    assert.equal(body.user.portal, 'director')
    assert.equal(typeof body.token, 'string')
    assert.ok(body.token.length > 20)
  })
})

describe('protected routes reject missing/invalid tokens', () => {
  const protectedRoutes = ['/api/staff', '/api/shifts', '/api/leave', '/api/emergency', '/debug/sessions']

  for (const route of protectedRoutes) {
    it(`GET ${route} without a token returns 401`, async () => {
      const { status } = await api(route)
      assert.equal(status, 401)
    })

    it(`GET ${route} with a garbage token returns 401`, async () => {
      const { status, body } = await api(route, { headers: { Authorization: 'Bearer not-a-real-token' } })
      assert.equal(status, 401)
      assert.match(body.error, /invalid|expired/i)
    })
  }

  it('GET /healthz needs no token (public monitoring endpoint)', async () => {
    const { status, body } = await api('/healthz')
    assert.equal(status, 200)
    assert.equal(body.ok, true)
  })
})

describe('GET /api/auth/me', () => {
  it('returns the caller\'s identity when authenticated', async () => {
    const { status, body } = await api('/api/auth/me', { headers: { Authorization: `Bearer ${directorToken}` } })
    assert.equal(status, 200)
    assert.equal(body.user.email, 'director@efar.com.sg')
    assert.equal(body.user.portal, 'director')
  })
})

describe('role-based authorization (director-only routes reject staff tokens)', () => {
  it('staff cannot create a staff member (403), director can', async () => {
    const denied = await api('/api/staff', {
      method: 'POST',
      headers: { Authorization: `Bearer ${staffToken}` },
      body: JSON.stringify({ name: 'Should Not Be Created', phone: '6500000002', role: 'EMT' }),
    })
    assert.equal(denied.status, 403)
    assert.match(denied.body.error, /forbidden|permission/i)
  })

  it('staff cannot approve/reject/delete a leave request (403)', async () => {
    const approve = await api('/api/leave/approve/LR-does-not-exist', { method: 'POST', headers: { Authorization: `Bearer ${staffToken}` } })
    assert.equal(approve.status, 403)

    const reject = await api('/api/leave/reject/LR-does-not-exist', { method: 'POST', headers: { Authorization: `Bearer ${staffToken}` } })
    assert.equal(reject.status, 403)

    const del = await api('/api/leave/LR-does-not-exist', { method: 'DELETE', headers: { Authorization: `Bearer ${staffToken}` } })
    assert.equal(del.status, 403)
  })

  it('staff cannot broadcast an emergency (403)', async () => {
    const { status } = await api('/api/emergency/broadcast', {
      method: 'POST',
      headers: { Authorization: `Bearer ${staffToken}` },
      body: JSON.stringify({ date: '2026-08-01', start: '08:00', end: '20:00', ambulance: 'AMB-01' }),
    })
    assert.equal(status, 403)
  })

  it('staff CAN still read staff/leave/shifts/emergency lists (read access is shared)', async () => {
    for (const path of ['/api/staff', '/api/leave', '/api/shifts', '/api/emergency']) {
      const { status } = await api(path, { headers: { Authorization: `Bearer ${staffToken}` } })
      assert.equal(status, 200, `expected 200 reading ${path} as staff`)
    }
  })

  it('director is not blocked by role checks on the same routes (gets past 403 to real business logic)', async () => {
    const { status, body } = await api('/api/leave/approve/LR-does-not-exist', { method: 'POST', headers: { Authorization: `Bearer ${directorToken}` } })
    assert.equal(status, 404) // 404 "Not found", not 403 — proves the role check passed
    assert.equal(body.error, 'Not found')
  })
})

describe('Staff CRUD (full cycle, self-cleaning)', () => {
  let createdId

  it('creates a staff member', async () => {
    const { status, body } = await api('/api/staff', {
      method: 'POST',
      headers: { Authorization: `Bearer ${directorToken}` },
      body: JSON.stringify({ name: 'Test Runner', phone: '6500000000', role: 'EMT' }),
    })
    assert.equal(status, 200)
    assert.equal(body.name, 'Test Runner')
    assert.equal(body.phone, '6500000000')
    assert.ok(body.id.startsWith('S-'))
    createdId = body.id
  })

  it('rejects creation with a missing required field', async () => {
    const { status, body } = await api('/api/staff', {
      method: 'POST',
      headers: { Authorization: `Bearer ${directorToken}` },
      body: JSON.stringify({ name: 'No Phone Or Role' }),
    })
    assert.equal(status, 400)
    assert.match(body.error, /required/i)
  })

  it('reads the created staff member back', async () => {
    const { status, body } = await api(`/api/staff/${createdId}`, { headers: { Authorization: `Bearer ${directorToken}` } })
    assert.equal(status, 200)
    assert.equal(body.id, createdId)
  })

  it('updates the staff member', async () => {
    const { status, body } = await api(`/api/staff/${createdId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${directorToken}` },
      body: JSON.stringify({ name: 'Test Runner Updated', phone: '6500000000', role: 'Driver' }),
    })
    assert.equal(status, 200)
    assert.equal(body.name, 'Test Runner Updated')
    assert.equal(body.role, 'Driver')
  })

  it('archives the staff member (soft delete, not a hard delete)', async () => {
    const { status, body } = await api(`/api/staff/${createdId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${directorToken}` },
    })
    assert.equal(status, 200)
    assert.match(body.message, /archived/i)
  })

  it('404s reading the now-archived staff member', async () => {
    const { status } = await api(`/api/staff/${createdId}`, { headers: { Authorization: `Bearer ${directorToken}` } })
    assert.equal(status, 404)
  })

  after(async () => {
    // Safety net: if an assertion above failed mid-sequence, make sure the
    // test record doesn't linger in the real database.
    if (createdId) await api(`/api/staff/${createdId}`, { method: 'DELETE', headers: { Authorization: `Bearer ${directorToken}` } }).catch(() => {})
  })
})

describe('Leave request error paths (success paths send real WhatsApp messages, intentionally not exercised here)', () => {
  it('404s approving a non-existent leave request', async () => {
    const { status, body } = await api('/api/leave/approve/LR-does-not-exist', {
      method: 'POST',
      headers: { Authorization: `Bearer ${directorToken}` },
    })
    assert.equal(status, 404)
    assert.equal(body.error, 'Not found')
  })

  it('404s rejecting a non-existent leave request', async () => {
    const { status, body } = await api('/api/leave/reject/LR-does-not-exist', {
      method: 'POST',
      headers: { Authorization: `Bearer ${directorToken}` },
      body: JSON.stringify({ reason: 'test' }),
    })
    assert.equal(status, 404)
    assert.equal(body.error, 'Not found')
  })

  it('404s deleting a non-existent leave request', async () => {
    const { status, body } = await api('/api/leave/LR-does-not-exist', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${directorToken}` },
    })
    assert.equal(status, 404)
    assert.equal(body.error, 'Not found')
  })
})

describe('Emergency broadcast validation', () => {
  it('rejects a broadcast with missing required fields', async () => {
    const { status, body } = await api('/api/emergency/broadcast', {
      method: 'POST',
      headers: { Authorization: `Bearer ${directorToken}` },
      body: JSON.stringify({ date: '2026-08-01' }), // missing start/end/ambulance
    })
    assert.equal(status, 400)
    assert.match(body.error, /required/i)
  })

  it('404s deleting a non-existent broadcast', async () => {
    const { status, body } = await api('/api/emergency/EM-does-not-exist', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${directorToken}` },
    })
    assert.equal(status, 404)
    assert.equal(body.error, 'Not found')
  })
})

describe('Conflict Detection CRUD (full cycle, self-cleaning, director-only)', () => {
  let createdId

  it('staff cannot even read conflicts (403) — Director-only feature, unlike staff/leave/shifts', async () => {
    const { status } = await api('/api/conflicts', { headers: { Authorization: `Bearer ${staffToken}` } })
    assert.equal(status, 403)
  })

  it('creates a conflict', async () => {
    const { status, body } = await api('/api/conflicts', {
      method: 'POST',
      headers: { Authorization: `Bearer ${directorToken}` },
      body: JSON.stringify({ type: 'Double Booking', staff: 'Test Runner', shift1: 'AMB-01 08:00', shift2: 'AMB-02 09:00', date: '2026-08-01', severity: 'High' }),
    })
    assert.equal(status, 200)
    assert.equal(body.status, 'open')
    assert.ok(body.id.startsWith('C-'))
    createdId = body.id
  })

  it('rejects creation with a missing required field', async () => {
    const { status, body } = await api('/api/conflicts', {
      method: 'POST',
      headers: { Authorization: `Bearer ${directorToken}` },
      body: JSON.stringify({ type: 'Double Booking' }),
    })
    assert.equal(status, 400)
    assert.match(body.error, /required/i)
  })

  it('rejects creation with an invalid severity', async () => {
    const { status, body } = await api('/api/conflicts', {
      method: 'POST',
      headers: { Authorization: `Bearer ${directorToken}` },
      body: JSON.stringify({ type: 'Double Booking', staff: 'Test Staff', shift1: 'a', shift2: 'b', date: '2026-08-01', severity: 'Critical' }),
    })
    assert.equal(status, 400)
    assert.match(body.error, /one of/i)
  })

  it('reads the conflict list and finds the created one', async () => {
    const { status, body } = await api('/api/conflicts', { headers: { Authorization: `Bearer ${directorToken}` } })
    assert.equal(status, 200)
    assert.ok(body.some(c => c.id === createdId))
  })

  it('updates the conflict (resolve)', async () => {
    const { status, body } = await api(`/api/conflicts/${createdId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${directorToken}` },
      body: JSON.stringify({ status: 'resolved' }),
    })
    assert.equal(status, 200)
    assert.equal(body.status, 'resolved')
    assert.ok(body.resolvedAt)
  })

  it('deletes the conflict', async () => {
    const { status, body } = await api(`/api/conflicts/${createdId}`, { method: 'DELETE', headers: { Authorization: `Bearer ${directorToken}` } })
    assert.equal(status, 200)
    assert.match(body.message, /deleted/i)
  })

  it('404s reading the now-deleted conflict via update', async () => {
    const { status } = await api(`/api/conflicts/${createdId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${directorToken}` },
      body: JSON.stringify({ status: 'open' }),
    })
    assert.equal(status, 404)
  })

  after(async () => {
    if (createdId) await api(`/api/conflicts/${createdId}`, { method: 'DELETE', headers: { Authorization: `Bearer ${directorToken}` } }).catch(() => {})
  })
})

describe('Change password validation (against the real seeded staff account)', () => {
  let staffToken

  before(async () => {
    const { body } = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'kumar.raj@efar.com.sg', password: 'paramedic123' }),
    })
    staffToken = body.token
  })

  it('rejects the wrong current password', async () => {
    const { status, body } = await api('/api/auth/password', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${staffToken}` },
      body: JSON.stringify({ currentPassword: 'not-the-real-password', newPassword: 'somethingnew1' }),
    })
    assert.equal(status, 401)
    assert.match(body.error, /incorrect/i)
  })

  it('rejects a new password under 8 characters', async () => {
    const { status, body } = await api('/api/auth/password', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${staffToken}` },
      body: JSON.stringify({ currentPassword: 'paramedic123', newPassword: 'short' }),
    })
    assert.equal(status, 400)
    assert.match(body.error, /8 characters/i)
  })

  // Deliberately not testing the success path here — it would change the
  // real seeded demo account's password, breaking every other test/demo run
  // that logs in as kumar.raj@efar.com.sg. The success path IS exercised
  // manually (see the AI workflow log for the full change → revert cycle).
})
