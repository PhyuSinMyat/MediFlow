import { describe, it, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

// ---------------------------------------------------------------------------
// ACTIVE_STAFF_FILTER — the shared exclude-terminated/archived filter added
// to 17 services this session (dashboard, recommendations, the WhatsApp
// bot's phone lookup, roster generation, leave balance, search, etc.).
// staff-lifecycle.test.js already covers the status state machine itself;
// this file covers the *cross-cutting effect* of the filter — that a
// terminated or archived employee is actually excluded from real
// operational code paths, not just from the raw query shape.
//
// Same isolation convention as Bhargavi Venkatesh/leave-impact.test.js:
// MONGODB_URI/MONGO_URI cleared before connectDB() runs, so it falls back
// to its own ephemeral in-memory MongoDB rather than touching a real
// dev/prod database.
// ---------------------------------------------------------------------------

delete process.env.MONGODB_URI
delete process.env.MONGO_URI

const { connectDB, disconnectDB } = await import('../../src/db.js')
const { default: Staff, ACTIVE_STAFF_FILTER } = await import('../../src/models/Staff.js')
const { findStaffByPhone } = await import('../../src/services/botService.js')
const { rankCandidates } = await import('../../src/services/recommendationService.js')

function staffRecord(overrides = {}) {
  return {
    id: 'S-TEST', name: 'Test Person', phone: '65000000', role: 'Paramedic',
    employmentType: 'full-time', status: 'active', deletedAt: null,
    ...overrides,
  }
}

before(async () => {
  delete process.env.MONGODB_URI
  delete process.env.MONGO_URI
  await connectDB()
})

after(async () => {
  await disconnectDB()
})

beforeEach(async () => {
  await Staff.deleteMany({})
})

describe('ACTIVE_STAFF_FILTER — the filter shape itself', () => {
  it('excludes terminated staff', async () => {
    await Staff.create(staffRecord({ id: 'S-1', status: 'terminated' }))
    await Staff.create(staffRecord({ id: 'S-2', status: 'active' }))
    const result = await Staff.find(ACTIVE_STAFF_FILTER).lean()
    assert.deepEqual(result.map((s) => s.id).sort(), ['S-2'])
  })

  it('excludes archived (deletedAt set) staff, regardless of status', async () => {
    await Staff.create(staffRecord({ id: 'S-1', status: 'active', deletedAt: new Date() }))
    await Staff.create(staffRecord({ id: 'S-2', status: 'active' }))
    const result = await Staff.find(ACTIVE_STAFF_FILTER).lean()
    assert.deepEqual(result.map((s) => s.id).sort(), ['S-2'])
  })

  it('includes onboarding and offboarding staff — only terminated/archived are excluded', async () => {
    await Staff.create(staffRecord({ id: 'S-ONBOARDING', status: 'onboarding' }))
    await Staff.create(staffRecord({ id: 'S-OFFBOARDING', status: 'offboarding' }))
    await Staff.create(staffRecord({ id: 'S-TERMINATED', status: 'terminated' }))
    const result = await Staff.find(ACTIVE_STAFF_FILTER).lean()
    assert.deepEqual(result.map((s) => s.id).sort(), ['S-OFFBOARDING', 'S-ONBOARDING'])
  })
})

describe('botService.findStaffByPhone — WhatsApp bot staff recognition', () => {
  it('does not recognize a terminated employee by phone', async () => {
    await Staff.create(staffRecord({ id: 'S-1', phone: '6591112222', status: 'terminated' }))
    const found = await findStaffByPhone('6591112222')
    assert.equal(found, null)
  })

  it('does not recognize an archived employee by phone', async () => {
    await Staff.create(staffRecord({ id: 'S-1', phone: '6591112222', deletedAt: new Date() }))
    const found = await findStaffByPhone('6591112222')
    assert.equal(found, null)
  })

  it('still recognizes an active employee by phone', async () => {
    await Staff.create(staffRecord({ id: 'S-1', phone: '6591112222', status: 'active' }))
    const found = await findStaffByPhone('6591112222')
    assert.equal(found?.id, 'S-1')
  })
})

describe('recommendationService.rankCandidates — replacement suggestions', () => {
  it('never suggests a terminated employee as a replacement candidate', async () => {
    await Staff.create(staffRecord({ id: 'S-TERMINATED', role: 'Paramedic', status: 'terminated' }))
    await Staff.create(staffRecord({ id: 'S-ACTIVE', role: 'Paramedic', status: 'active', phone: '65000001' }))

    const results = await rankCandidates({ role: 'Paramedic', date: '2026-08-10' })
    const ids = results.map((r) => r.staffId ?? r.id)
    assert.ok(!ids.includes('S-TERMINATED'), 'terminated staff must never appear as a candidate')
  })

  it('returns no candidates when the only staff of that role is terminated', async () => {
    await Staff.create(staffRecord({ id: 'S-TERMINATED', role: 'Driver', status: 'terminated' }))
    const results = await rankCandidates({ role: 'Driver', date: '2026-08-10' })
    assert.deepEqual(results, [])
  })
})
