import { describe, it, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

// ---------------------------------------------------------------------------
// Constraint Validation Engine — rosterValidationService.validateRosterForPublish.
//
// Focus: the alignment fix that makes the pre-publish validator agree with the
// conflict scan's "only future days are actionable" scope. The SAME structural
// problem (an ambulance running with one role and no cover) must BLOCK
// publishing when it's in the future, but NOT block it when it's already in the
// past (nothing left to act on) — otherwise publish "found an error" that the
// scan called clean.
//
// Uses far-future (2999) and far-past (2000) months so the result is
// deterministic regardless of when the suite runs.
// ---------------------------------------------------------------------------

delete process.env.MONGODB_URI
delete process.env.MONGO_URI

const { connectDB, disconnectDB } = await import('../../src/db.js')
const { default: Staff } = await import('../../src/models/Staff.js')
const { default: Roster } = await import('../../src/models/Roster.js')
const { validateRosterForPublish } = await import('../../src/services/rosterValidationService.js')

before(async () => {
  delete process.env.MONGODB_URI
  delete process.env.MONGO_URI
  await connectDB()
})
after(async () => { await disconnectDB() })
beforeEach(async () => {
  await Staff.deleteMany({})
  await Roster.deleteMany({})
})

// An ambulance (D1) where the Driver works but the Paramedic is off with no
// cover — an "Ambulance operational" failure — on the given date.
async function seedUnderstaffed(year, month, date) {
  await Staff.create([
    { id: 'S-D1', name: 'Drv One', phone: '65000001', role: 'Driver' },
    { id: 'S-P1', name: 'Med One', phone: '65000011', role: 'Paramedic' },
  ])
  await Roster.create({
    year, month, role: 'Driver', status: 'draft', summary: {},
    slotMap: { D1: { staffId: 'S-D1', name: 'Drv One', phone: '65000001' } },
    roster: [{ date, day: 'Wed', D1: 'W' }],
  })
  await Roster.create({
    year, month, role: 'Paramedic', status: 'draft', summary: {},
    slotMap: { D1: { staffId: 'S-P1', name: 'Med One', phone: '65000011' } },
    roster: [{ date, day: 'Wed', D1: '' }], // paramedic off, nobody covering
  })
}

const checkByKey = (result, key) => result.checks.find((c) => c.key === key)

describe('validateRosterForPublish — future issues block publishing', () => {
  it('flags an understaffed ambulance on a FUTURE day', async () => {
    await seedUnderstaffed(2999, 1, '2999-01-15')
    const result = await validateRosterForPublish(2999, 1)

    assert.equal(result.readyToPublish, false)
    const op = checkByKey(result, 'ambulanceOperational')
    assert.equal(op.pass, false)
    assert.ok(op.failCount >= 1)
  })
})

describe('validateRosterForPublish — past issues do NOT block (aligns with the scan)', () => {
  it('does not flag the same understaffed ambulance on a PAST day', async () => {
    await seedUnderstaffed(2000, 1, '2000-01-15')
    const result = await validateRosterForPublish(2000, 1)

    // The one date is in the past, so no date-specific check can flag it —
    // exactly what the conflict scan does — so the month is publishable.
    assert.equal(checkByKey(result, 'ambulanceOperational').pass, true)
    assert.equal(result.readyToPublish, true)
  })
})

describe('validateRosterForPublish — no schedule generated', () => {
  it('reports a blocked reason when nothing exists for the month', async () => {
    const result = await validateRosterForPublish(2999, 2)
    assert.equal(result.readyToPublish, false)
    assert.match(result.blockedReason, /no schedule/i)
  })
})
