import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import dotenv from 'dotenv'
import mongoose from 'mongoose'
import Staff from '../../src/models/Staff.js'

dotenv.config()

// ---------------------------------------------------------------------------
// Integration tests against the REAL running backend for
// PUT /api/staff/:id/status (staffController.updateStatus, staffRoutes.js)
// — self-contained (own login + own Mongoose connection), same style as
// "Phyu Sin Myat/leave-type-api.test.js": hits http://localhost:3001
// directly, so `npm run dev` (or `npm start`) must already be running
// against a real MongoDB connection before running this file.
//
// staff-lifecycle.test.js (unit) already covers the business-rule 400s
// (illegal transition, missing reason, archived record) by calling the
// controller directly — it never goes through the Express route, so it
// never exercises validateBody(statusFields). This file closes that gap:
// it hits the real HTTP route, so the shape-validation 400 (missing/invalid
// `status`) is actually proven to behave as api-documentation.md describes,
// not just assumed from reading staffRoutes.js.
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
let createdId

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

  await mongoose.connect(process.env.MONGODB_URI)

  // A fresh onboarding hire to move through PUT /api/staff/:id/status —
  // isolated from every other suite's fixtures, cleaned up in `after`.
  const create = await api('/api/staff', {
    method: 'POST',
    headers: { Authorization: `Bearer ${directorToken}` },
    body: JSON.stringify({ name: `Status API Test ${Date.now()}`, phone: '65900000' + String(Date.now()).slice(-2), role: 'Paramedic' }),
  })
  assert.equal(create.status, 200, 'setup: creating the fixture staff member must succeed')
  createdId = create.body.id
})

after(async () => {
  if (createdId) await Staff.deleteOne({ id: createdId }).catch(() => {}) // real cleanup of the test fixture itself
  await mongoose.disconnect()
})

describe('PUT /api/staff/:id/status — shape validation (validateBody, runs before the controller)', () => {
  it('rejects a missing status field with a 400 before it ever reaches the transition check', async () => {
    const { status, body } = await api(`/api/staff/${createdId}/status`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${directorToken}` },
      body: JSON.stringify({ reason: 'no status field at all' }),
    })
    assert.equal(status, 400)
    assert.match(body.error, /status is required/i)
  })

  it('rejects a status value outside the enum with a 400', async () => {
    const { status, body } = await api(`/api/staff/${createdId}/status`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${directorToken}` },
      body: JSON.stringify({ status: 'retired' }),
    })
    assert.equal(status, 400)
    assert.match(body.error, /one of/i)
  })

  it('staff cannot call this endpoint at all (403, before shape validation even runs)', async () => {
    const { status } = await api(`/api/staff/${createdId}/status`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${staffToken}` },
      body: JSON.stringify({ status: 'active' }),
    })
    assert.equal(status, 403)
  })

  it('a well-formed request still succeeds (onboarding -> active, sanity check the fixture is otherwise healthy)', async () => {
    const { status, body } = await api(`/api/staff/${createdId}/status`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${directorToken}` },
      body: JSON.stringify({ status: 'active' }),
    })
    assert.equal(status, 200)
    assert.equal(body.status, 'active')
  })
})
