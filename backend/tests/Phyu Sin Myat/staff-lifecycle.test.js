import { describe, it, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

// ---------------------------------------------------------------------------
// Employee lifecycle status + soft delete — staffController.js.
//
// Same isolation convention as Bhargavi Venkatesh/leave-impact.test.js:
// MONGODB_URI/MONGO_URI are cleared before connectDB() runs, so it falls back
// to its own ephemeral in-memory MongoDB rather than touching a real
// dev/prod database. Controller functions are called directly with plain
// mock req/res objects (Express handlers are just (req, res) => ...), rather
// than going through supertest/a running server — this file doesn't need
// index.js's routing or auth middleware, only the transition/validation
// logic that actually lives in staffController.js itself.
// ---------------------------------------------------------------------------

delete process.env.MONGODB_URI
delete process.env.MONGO_URI

const { connectDB, disconnectDB } = await import('../../src/db.js')
const { default: Staff } = await import('../../src/models/Staff.js')
const { default: DecisionLog } = await import('../../src/models/DecisionLog.js')
const staffController = await import('../../src/controllers/staffController.js')

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this },
    json(payload) { this.body = payload; return this },
  }
}

async function seedStaff(overrides = {}) {
  const record = {
    id: 'S-TEST-001', name: 'Test Paramedic', phone: '65000001', role: 'Paramedic',
    employmentType: 'full-time', status: 'active',
    ...overrides,
  }
  await Staff.create(record)
  return record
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
  await DecisionLog.deleteMany({})
})

describe('staffController.create — new hires default to onboarding', () => {
  it('sets status: "onboarding" and a hireDate, not "active"', async () => {
    const req = { body: { name: 'New Hire', phone: '65099999', role: 'Driver', employmentType: 'full-time' } }
    const res = mockRes()
    await staffController.create(req, res)

    assert.equal(res.body.status, 'onboarding')
    assert.ok(res.body.hireDate)

    const stored = await Staff.findOne({ id: res.body.id }).lean()
    assert.equal(stored.status, 'onboarding')
  })
})

describe('staffController.updateStatus — allowed transitions', () => {
  it('onboarding -> active succeeds with no reason required', async () => {
    const person = await seedStaff({ status: 'onboarding' })
    const res = mockRes()
    await staffController.updateStatus({ params: { id: person.id }, body: { status: 'active' } }, res)

    assert.equal(res.statusCode, 200)
    assert.equal(res.body.status, 'active')
  })

  it('active -> offboarding succeeds with a reason', async () => {
    const person = await seedStaff({ status: 'active' })
    const res = mockRes()
    await staffController.updateStatus(
      { params: { id: person.id }, body: { status: 'offboarding', reason: 'Resigned' } }, res
    )

    assert.equal(res.statusCode, 200)
    assert.equal(res.body.status, 'offboarding')
    assert.equal(res.body.statusReason, 'Resigned')
  })

  it('offboarding -> terminated succeeds with a reason and sets endDate', async () => {
    const person = await seedStaff({ status: 'offboarding' })
    const res = mockRes()
    await staffController.updateStatus(
      { params: { id: person.id }, body: { status: 'terminated', reason: 'End of notice period' } }, res
    )

    assert.equal(res.statusCode, 200)
    assert.equal(res.body.status, 'terminated')
    assert.ok(res.body.endDate)
  })

  it('offboarding -> active (cancel offboarding) clears endDate', async () => {
    const person = await seedStaff({ status: 'offboarding', endDate: new Date() })
    const res = mockRes()
    await staffController.updateStatus({ params: { id: person.id }, body: { status: 'active' } }, res)

    assert.equal(res.statusCode, 200)
    assert.equal(res.body.status, 'active')
    assert.equal(res.body.endDate, null)
  })

  it('terminated -> active (rehire) succeeds', async () => {
    const person = await seedStaff({ status: 'terminated', endDate: new Date() })
    const res = mockRes()
    await staffController.updateStatus({ params: { id: person.id }, body: { status: 'active' } }, res)

    assert.equal(res.statusCode, 200)
    assert.equal(res.body.status, 'active')
  })
})

describe('staffController.updateStatus — rejected transitions', () => {
  it('rejects active -> terminated directly (must go through offboarding first)', async () => {
    const person = await seedStaff({ status: 'active' })
    const res = mockRes()
    await staffController.updateStatus(
      { params: { id: person.id }, body: { status: 'terminated', reason: 'Skipping offboarding' } }, res
    )

    assert.equal(res.statusCode, 400)
    assert.match(res.body.error, /Cannot move from/)

    const stored = await Staff.findOne({ id: person.id }).lean()
    assert.equal(stored.status, 'active', 'status must not have changed')
  })

  it('rejects offboarding without a reason', async () => {
    const person = await seedStaff({ status: 'active' })
    const res = mockRes()
    await staffController.updateStatus({ params: { id: person.id }, body: { status: 'offboarding' } }, res)

    assert.equal(res.statusCode, 400)
    assert.match(res.body.error, /reason/i)
  })

  it('rejects terminated without a reason', async () => {
    const person = await seedStaff({ status: 'offboarding' })
    const res = mockRes()
    await staffController.updateStatus({ params: { id: person.id }, body: { status: 'terminated' } }, res)

    assert.equal(res.statusCode, 400)
    assert.match(res.body.error, /reason/i)
  })

  it('rejects any status change on an archived record', async () => {
    const person = await seedStaff({ status: 'active', deletedAt: new Date() })
    const res = mockRes()
    await staffController.updateStatus({ params: { id: person.id }, body: { status: 'offboarding', reason: 'x' } }, res)

    assert.equal(res.statusCode, 400)
    assert.match(res.body.error, /archived/i)
  })

  it('404s for a non-existent staff id', async () => {
    const res = mockRes()
    await staffController.updateStatus({ params: { id: 'S-NOPE' }, body: { status: 'active' } }, res)
    assert.equal(res.statusCode, 404)
  })
})

describe('staffController.updateStatus — audit log', () => {
  it('writes a staff_status_changed DecisionLog entry on a successful transition', async () => {
    const person = await seedStaff({ status: 'active', name: 'Audit Test' })
    const res = mockRes()
    await staffController.updateStatus(
      { params: { id: person.id }, body: { status: 'offboarding', reason: 'Relocating' }, user: { name: 'Director Test' } }, res
    )
    assert.equal(res.statusCode, 200)

    const entry = await DecisionLog.findOne({ sourceType: 'Staff', sourceId: person.id }).lean()
    assert.ok(entry, 'expected a DecisionLog entry for this status change')
    assert.equal(entry.decisionType, 'staff_status_changed')
    assert.equal(entry.affectedEmployee, 'Audit Test')
    assert.equal(entry.reason, 'Relocating')
  })
})

describe('staffController.remove — soft delete (archive), not hard delete', () => {
  it('sets deletedAt instead of removing the document', async () => {
    const person = await seedStaff()
    const res = mockRes()
    await staffController.remove({ params: { id: person.id } }, res)

    assert.equal(res.statusCode, 200)
    const stored = await Staff.findOne({ id: person.id }).lean()
    assert.ok(stored, 'document must still exist after "delete"')
    assert.ok(stored.deletedAt, 'deletedAt must be set')
  })

  it('404s when deleting an already-archived record again', async () => {
    const person = await seedStaff({ deletedAt: new Date() })
    const res = mockRes()
    await staffController.remove({ params: { id: person.id } }, res)
    assert.equal(res.statusCode, 404)
  })
})

describe('staffController.list — archived visibility', () => {
  it('excludes archived records by default', async () => {
    await seedStaff({ id: 'S-ACTIVE', deletedAt: null })
    await seedStaff({ id: 'S-ARCHIVED', deletedAt: new Date() })

    const res = mockRes()
    await staffController.list({ query: {} }, res)

    const ids = res.body.map((s) => s.id)
    assert.ok(ids.includes('S-ACTIVE'))
    assert.ok(!ids.includes('S-ARCHIVED'))
  })

  it('includes archived records when includeArchived=true', async () => {
    await seedStaff({ id: 'S-ACTIVE', deletedAt: null })
    await seedStaff({ id: 'S-ARCHIVED', deletedAt: new Date() })

    const res = mockRes()
    await staffController.list({ query: { includeArchived: 'true' } }, res)

    const ids = res.body.map((s) => s.id)
    assert.ok(ids.includes('S-ACTIVE'))
    assert.ok(ids.includes('S-ARCHIVED'))
  })
})
