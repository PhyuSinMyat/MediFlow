import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import dotenv from 'dotenv'
import mongoose from 'mongoose'
import LeaveType from '../../src/models/LeaveType.js'

dotenv.config()

// ---------------------------------------------------------------------------
// Integration tests against the REAL running backend for the Leave Type
// Management module (LeaveType model, leaveTypeController.js,
// leaveTypeRoutes.js) — self-contained (own login + own Mongoose
// connection), same style/conventions as
// "Bhargavi Venkatesh/auth-and-api.test.js": hits http://localhost:3001
// directly, so `npm run dev` (or `npm start`) must already be running
// against a real MongoDB connection before running this file.
//
// Covers all 4 scenarios from the Leave Type Management spec:
//   1. Draft + Enabled  -> admin sees it, staff does not
//   2. Draft -> Released -> staff can now select it
//   3. Enabled -> Disabled -> staff can no longer select it, releaseStatus untouched
//   4. DELETE is a soft delete -> record remains in the database, enabledStatus -> Disabled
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

  // A separate Mongoose connection just for this test file's one direct-DB
  // assertion (that a soft-deleted LeaveType document still physically
  // exists) — independent of the live server's own connection; Mongoose/
  // MongoDB have no issue with two processes connected to the same DB.
  await mongoose.connect(process.env.MONGODB_URI)
})

after(async () => {
  await mongoose.disconnect()
})

describe('Leave Type CRUD (full cycle, self-cleaning, director-only writes)', () => {
  let createdId
  const testName = `Training Leave ${Date.now()}`

  it('staff cannot create a leave type (403)', async () => {
    const { status } = await api('/api/leave-types', {
      method: 'POST',
      headers: { Authorization: `Bearer ${staffToken}` },
      body: JSON.stringify({ name: 'Should Not Be Created', requiresDocument: false, releaseStatus: 'Draft', enabledStatus: 'Enabled' }),
    })
    assert.equal(status, 403)
  })

  // Scenario 1: Admin creates "Training Leave" as Draft + Enabled — admin
  // sees it, staff does not.
  it('creates a leave type as Draft + Enabled (Scenario 1)', async () => {
    const { status, body } = await api('/api/leave-types', {
      method: 'POST',
      headers: { Authorization: `Bearer ${directorToken}` },
      body: JSON.stringify({ name: testName, description: 'Professional development leave', maxDays: 5, requiresDocument: false, releaseStatus: 'Draft', enabledStatus: 'Enabled' }),
    })
    assert.equal(status, 200)
    assert.equal(body.name, testName)
    assert.equal(body.description, 'Professional development leave')
    assert.equal(body.maxDays, 5)
    assert.equal(body.requiresDocument, false)
    assert.equal(body.releaseStatus, 'Draft')
    assert.equal(body.enabledStatus, 'Enabled')
    assert.ok(body.id.startsWith('LT-'))
    createdId = body.id
  })

  it('rejects creation with a missing required field', async () => {
    const { status, body } = await api('/api/leave-types', {
      method: 'POST',
      headers: { Authorization: `Bearer ${directorToken}` },
      body: JSON.stringify({ maxDays: 5 }), // no name, requiresDocument, releaseStatus, enabledStatus
    })
    assert.equal(status, 400)
    assert.match(body.error, /required/i)
  })

  it('rejects an invalid releaseStatus value', async () => {
    const { status, body } = await api('/api/leave-types', {
      method: 'POST',
      headers: { Authorization: `Bearer ${directorToken}` },
      body: JSON.stringify({ name: 'Bad Status Leave', requiresDocument: false, releaseStatus: 'Published', enabledStatus: 'Enabled' }),
    })
    assert.equal(status, 400)
    assert.match(body.error, /one of/i)
  })

  it('rejects creating a duplicate name', async () => {
    const { status, body } = await api('/api/leave-types', {
      method: 'POST',
      headers: { Authorization: `Bearer ${directorToken}` },
      body: JSON.stringify({ name: testName, requiresDocument: false, releaseStatus: 'Draft', enabledStatus: 'Enabled' }),
    })
    assert.equal(status, 400)
    assert.match(body.error, /already exists/i)
  })

  it('Scenario 1 (continued): Draft is invisible to staff, visible to the director', async () => {
    const asStaff = await api('/api/leave-types', { headers: { Authorization: `Bearer ${staffToken}` } })
    assert.equal(asStaff.status, 200)
    assert.ok(!asStaff.body.some(t => t.id === createdId), 'staff should not see a Draft leave type')

    const asDirector = await api('/api/leave-types', { headers: { Authorization: `Bearer ${directorToken}` } })
    assert.equal(asDirector.status, 200)
    assert.ok(asDirector.body.some(t => t.id === createdId), 'director should see every non-deleted leave type, including Drafts')
  })

  // Scenario 2: Draft -> Released takes effect immediately.
  it('Scenario 2: Draft -> Released makes it immediately visible to staff', async () => {
    const release = await api(`/api/leave-types/${createdId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${directorToken}` },
      body: JSON.stringify({ name: testName, requiresDocument: false, releaseStatus: 'Released', enabledStatus: 'Enabled' }),
    })
    assert.equal(release.status, 200)
    assert.equal(release.body.releaseStatus, 'Released')

    const asStaff = await api('/api/leave-types', { headers: { Authorization: `Bearer ${staffToken}` } })
    assert.ok(asStaff.body.some(t => t.id === createdId), 'staff should see it once Released (and still Enabled)')
  })

  // Scenario 3: disabling (Enabled -> Disabled) hides it from staff without
  // touching releaseStatus or deleting the record.
  it('Scenario 3: Enabled -> Disabled hides it from staff; releaseStatus untouched', async () => {
    const disable = await api(`/api/leave-types/${createdId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${directorToken}` },
      body: JSON.stringify({ name: testName, requiresDocument: false, releaseStatus: 'Released', enabledStatus: 'Disabled' }),
    })
    assert.equal(disable.status, 200)
    assert.equal(disable.body.enabledStatus, 'Disabled')
    assert.equal(disable.body.releaseStatus, 'Released') // untouched by the enabledStatus change

    const asStaff = await api('/api/leave-types', { headers: { Authorization: `Bearer ${staffToken}` } })
    assert.ok(!asStaff.body.some(t => t.id === createdId), 'staff should not see it while Disabled')

    const asDirector = await api('/api/leave-types', { headers: { Authorization: `Bearer ${directorToken}` } })
    assert.ok(asDirector.body.some(t => t.id === createdId), 'director still sees Disabled (but not deleted) types')

    // Turn it back on for the next tests.
    await api(`/api/leave-types/${createdId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${directorToken}` },
      body: JSON.stringify({ name: testName, requiresDocument: false, releaseStatus: 'Released', enabledStatus: 'Enabled' }),
    })
  })

  it('updates other editable fields (name, description, maxDays, requiresDocument)', async () => {
    const { status, body } = await api(`/api/leave-types/${createdId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${directorToken}` },
      body: JSON.stringify({ name: testName, description: 'Updated description', maxDays: 10, requiresDocument: true, releaseStatus: 'Released', enabledStatus: 'Enabled' }),
    })
    assert.equal(status, 200)
    assert.equal(body.description, 'Updated description')
    assert.equal(body.maxDays, 10)
    assert.equal(body.requiresDocument, true)
  })

  // Scenario 4: delete is a SOFT delete — record remains in the database
  // (fetchable neither by staff nor via the normal API list, but never
  // physically removed), enabledStatus flips to Disabled too.
  it('Scenario 4: DELETE is a soft delete — record remains, enabledStatus becomes Disabled', async () => {
    const { status, body } = await api(`/api/leave-types/${createdId}`, { method: 'DELETE', headers: { Authorization: `Bearer ${directorToken}` } })
    assert.equal(status, 200)
    assert.match(body.message, /deleted/i)
  })

  it('404s reading the now-soft-deleted leave type via the API (hidden, not gone)', async () => {
    const { status } = await api(`/api/leave-types/${createdId}`, { headers: { Authorization: `Bearer ${directorToken}` } })
    assert.equal(status, 404)
  })

  it('the soft-deleted document still physically exists in MongoDB with deletedAt set', async () => {
    const doc = await LeaveType.findOne({ id: createdId }).lean()
    assert.ok(doc, 'document must not be physically removed by a soft delete')
    assert.ok(doc.deletedAt, 'deletedAt should be set')
    assert.equal(doc.enabledStatus, 'Disabled')
  })

  after(async () => {
    if (createdId) await LeaveType.deleteOne({ id: createdId }).catch(() => {}) // real cleanup of the test fixture itself
  })
})
