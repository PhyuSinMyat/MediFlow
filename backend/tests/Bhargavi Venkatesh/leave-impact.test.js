import { describe, it, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

// ---------------------------------------------------------------------------
// Leave Decision Support — leaveImpactService.js.
//
// This exercises the real service against a real Mongoose connection, but
// NEVER against the app's actual database: MONGODB_URI/MONGO_URI are cleared
// below before connectDB() runs, so connectDB() (src/db.js) falls back to
// its own ephemeral in-memory MongoDB (mongodb-memory-server, already a
// devDependency) instead. Every Staff/Roster fixture created here lives only
// in that throwaway instance and disappears when the process exits — nothing
// is ever written to a real dev/prod database.
// ---------------------------------------------------------------------------

delete process.env.MONGODB_URI
delete process.env.MONGO_URI

const { connectDB, disconnectDB } = await import('../../src/db.js')
const { default: Staff } = await import('../../src/models/Staff.js')
const { default: Roster } = await import('../../src/models/Roster.js')
const { default: Conflict } = await import('../../src/models/Conflict.js')
const { computeLeaveImpact } = await import('../../src/services/leaveImpactService.js')

// Local-time date-component arithmetic — matches leaveImpactService.js's own
// addDays/mondayOf (never toISOString() after local-time parsing; that
// silently shifts by a day outside UTC).
function addDays(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00`)
  d.setDate(d.getDate() + n)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${dd}`
}
function mondayOf(dateStr) {
  const d = new Date(`${dateStr}T00:00:00`)
  const day = d.getDay()
  return addDays(dateStr, (day === 0 ? -6 : 1) - day)
}

function leaveRecord(overrides = {}) {
  return {
    id: 'LR-TEST', phone: '65000001', fullName: 'Test Driver', role: 'Driver',
    leaveDates: '10 Jan 2027', ambulance: 'AMB-01', leaveType: 'Annual Leave',
    mcDocument: 'N/A', mcVerification: { status: 'not-applicable', reason: null },
    status: 'pending', submittedAt: new Date('2027-01-01'),
    approvedAt: null, rejectedAt: null, reason: null,
    ...overrides,
  }
}

before(async () => {
  // Belt-and-suspenders: re-delete right before connecting, in case a future
  // import added above ever transitively pulls in config/env.js (whose
  // dotenv.config() call would repopulate these from the real .env file —
  // see conflict-detection.test.js's before() for the exact mechanism that
  // bit that file).
  delete process.env.MONGODB_URI
  delete process.env.MONGO_URI
  await connectDB()
})

after(async () => {
  await disconnectDB()
})

beforeEach(async () => {
  await Staff.deleteMany({})
  await Roster.deleteMany({})
  await Conflict.deleteMany({})
})

describe('computeLeaveImpact — degraded/early-exit paths (no fabricated recommendation)', () => {
  it('reports no-staff-match when the phone number matches no Staff record', async () => {
    const result = await computeLeaveImpact(leaveRecord({ phone: '65099999' }))
    assert.equal(result.staffMatchFound, false)
    assert.equal(result.applicability, 'no-staff-match')
    assert.equal(result.recommendation.decision, null)
    assert.equal(result.recommendation.confidenceScore, null)
  })

  it('reports not-roster-tracked for EMT staff (no roster/slot system for that role)', async () => {
    await Staff.create({ id: 'S-E1', name: 'Eddie Emt', phone: '65000002', role: 'EMT' })
    const result = await computeLeaveImpact(leaveRecord({ phone: '65000002', role: 'EMT' }))
    assert.equal(result.applicability, 'not-roster-tracked')
    assert.equal(result.recommendation.decision, null)
    assert.match(result.recommendation.reasons[0], /not part of the ambulance roster system/)
  })

  it('reports unparseable-dates when leaveDates cannot be parsed', async () => {
    await Staff.create({ id: 'S-D1', name: 'Test Driver', phone: '65000001', role: 'Driver' })
    const result = await computeLeaveImpact(leaveRecord({ leaveDates: 'sometime next month' }))
    assert.equal(result.applicability, 'unparseable-dates')
    assert.equal(result.recommendation.decision, null)
  })

  it('reports schedule-not-generated when no Roster exists for the affected month', async () => {
    await Staff.create({ id: 'S-D1', name: 'Test Driver', phone: '65000001', role: 'Driver' })
    const result = await computeLeaveImpact(leaveRecord({ leaveDates: '10 Jan 2099' }))
    assert.equal(result.applicability, 'schedule-not-generated')
    assert.equal(result.recommendation.decision, null)
    assert.equal(result.risk.level, 'Yellow')
  })
})

describe('computeLeaveImpact — replacement already manually assigned (deterministic Approve / Green)', () => {
  it('recommends Approve with Green risk and high confidence once a Director has actually assigned a replacement', async () => {
    await Staff.create([
      { id: 'S-D1', name: 'Test Driver', phone: '65000001', role: 'Driver' },
      { id: 'S-D9', name: 'Dana Nine', phone: '65000009', role: 'Driver' },
      { id: 'S-P1', name: 'Pat Medic', phone: '65000011', role: 'Paramedic' },
    ])
    await Roster.create({
      year: 2027, month: 1, role: 'Driver', status: 'draft',
      slotMap: { D1: { staffId: 'S-D1', name: 'Test Driver', phone: '65000001' }, D9: { staffId: 'S-D9', name: 'Dana Nine', phone: '65000009' } },
      // subs.D1 represents a real, already-made manual assignment (e.g. via
      // the Assign Replacement action) — never something computeLeaveImpact
      // infers on its own.
      roster: [{ date: '2027-01-10', day: 'Sun', D1: 'W', D9: '', subs: { D1: { staffId: 'S-D9', name: 'Dana Nine' } } }],
      summary: {},
    })
    await Roster.create({
      year: 2027, month: 1, role: 'Paramedic', status: 'draft',
      slotMap: { D1: { staffId: 'S-P1', name: 'Pat Medic', phone: '65000011' } },
      roster: [{ date: '2027-01-10', day: 'Sun', D1: 'W' }],
      summary: {},
    })

    const result = await computeLeaveImpact(leaveRecord({ status: 'approved', leaveDates: '10 Jan 2027' }))

    assert.equal(result.applicability, 'roster-tracked')
    assert.equal(result.scheduleFound, true)
    assert.equal(result.ambulance, 'AMB-01')
    assert.equal(result.coverage.totalAffectedWorkingDays, 1)
    assert.equal(result.coverage.daysUnderstaffedAfter, 0)
    assert.equal(result.coverage.coveragePctAfter, 100)
    assert.equal(result.risk.level, 'Green')
    assert.equal(result.recommendation.decision, 'Approve')
    assert.equal(result.warnings.length, 0)
    assert.equal(result.shiftBreakdown[0].coverName, 'Dana Nine')
  })

  it('shows every affected day as uncovered — never a simulated 100% — until a replacement is actually assigned', async () => {
    await Staff.create([
      { id: 'S-D1', name: 'Test Driver', phone: '65000001', role: 'Driver' },
      { id: 'S-D9', name: 'Dana Nine', phone: '65000009', role: 'Driver' },
      { id: 'S-P1', name: 'Pat Medic', phone: '65000011', role: 'Paramedic' },
    ])
    await Roster.create({
      year: 2027, month: 1, role: 'Driver', status: 'draft',
      slotMap: { D1: { staffId: 'S-D1', name: 'Test Driver', phone: '65000001' }, D9: { staffId: 'S-D9', name: 'Dana Nine', phone: '65000009' } },
      // D9 is genuinely free that day, but nobody has clicked Assign yet —
      // no row.subs entry at all.
      roster: [{ date: '2027-01-10', day: 'Sun', D1: 'W', D9: '' }],
      summary: {},
    })
    await Roster.create({
      year: 2027, month: 1, role: 'Paramedic', status: 'draft',
      slotMap: { D1: { staffId: 'S-P1', name: 'Pat Medic', phone: '65000011' } },
      roster: [{ date: '2027-01-10', day: 'Sun', D1: 'W' }],
      summary: {},
    })

    const result = await computeLeaveImpact(leaveRecord({ status: 'approved', leaveDates: '10 Jan 2027' }))

    assert.equal(result.coverage.daysUnderstaffedAfter, 1)
    assert.equal(result.coverage.coveragePctAfter, 0)
    assert.equal(result.shiftBreakdown[0].coverFound, false)
    // Still Green/Approve-with-Caution, not Reject — a same-role backup IS
    // available, it just hasn't been assigned. Feasibility and "has it
    // actually been done" are deliberately different signals.
    assert.equal(result.risk.level, 'Green')
    assert.equal(result.recommendation.decision, 'Approve with Caution')
    assert.match(result.recommendation.reasons[0], /still need a replacement manually assigned/)
    assert.equal(result.warnings[0].severity, 'Medium')
    assert.ok(result.replacementSuggestions.candidates.some((c) => c.staffId === 'S-D9'))
  })
})

describe('computeLeaveImpact — no replacement available (deterministic Reject / Red)', () => {
  it('recommends Reject with Red risk when no same-role backup is free that day', async () => {
    await Staff.create([
      { id: 'S-D1', name: 'Test Driver', phone: '65000001', role: 'Driver' },
      { id: 'S-P1', name: 'Pat Medic', phone: '65000011', role: 'Paramedic' },
    ])
    await Roster.create({
      year: 2027, month: 1, role: 'Driver', status: 'draft',
      slotMap: { D1: { staffId: 'S-D1', name: 'Test Driver', phone: '65000001' } }, // no backup slot at all
      roster: [{ date: '2027-01-10', day: 'Sun', D1: 'W' }],
      summary: {},
    })
    await Roster.create({
      year: 2027, month: 1, role: 'Paramedic', status: 'draft',
      slotMap: { D1: { staffId: 'S-P1', name: 'Pat Medic', phone: '65000011' } },
      roster: [{ date: '2027-01-10', day: 'Sun', D1: '' }], // paramedic also off -> zero crew (understaffed-full)
      summary: {},
    })

    const result = await computeLeaveImpact(leaveRecord({ leaveDates: '10 Jan 2027' }))

    assert.equal(result.coverage.daysUnderstaffedAfter, 1)
    assert.equal(result.risk.level, 'Red')
    assert.equal(result.recommendation.decision, 'Reject')
    assert.match(result.recommendation.reasons[0], /No qualified Driver replacement/)
    assert.equal(result.warnings[0].severity, 'High')
  })
})

describe('computeLeaveImpact — partial cover across a multi-day request (Approve with Caution / Yellow)', () => {
  it('flags the uncovered day while still approving with caution', async () => {
    await Staff.create([
      { id: 'S-D1', name: 'Test Driver', phone: '65000001', role: 'Driver' },
      { id: 'S-D9', name: 'Dana Nine', phone: '65000009', role: 'Driver' },
      { id: 'S-P1', name: 'Pat Medic', phone: '65000011', role: 'Paramedic' },
    ])
    await Roster.create({
      year: 2027, month: 2, role: 'Driver', status: 'draft',
      slotMap: { D1: { staffId: 'S-D1', name: 'Test Driver', phone: '65000001' }, D9: { staffId: 'S-D9', name: 'Dana Nine', phone: '65000009' } },
      roster: [
        { date: '2027-02-01', day: 'Mon', D1: 'W', D9: '', subs: { D1: { staffId: 'S-D9', name: 'Dana Nine' } } }, // already manually assigned
        { date: '2027-02-02', day: 'Tue', D1: 'W', D9: 'W' }, // D9 also working that day -> genuinely infeasible
        { date: '2027-02-03', day: 'Wed', D1: 'W', D9: '', subs: { D1: { staffId: 'S-D9', name: 'Dana Nine' } } }, // already manually assigned
      ],
      summary: {},
    })
    await Roster.create({
      year: 2027, month: 2, role: 'Paramedic', status: 'draft',
      slotMap: { D1: { staffId: 'S-P1', name: 'Pat Medic', phone: '65000011' } },
      roster: [
        { date: '2027-02-01', day: 'Mon', D1: 'W' },
        { date: '2027-02-02', day: 'Tue', D1: 'W' },
        { date: '2027-02-03', day: 'Wed', D1: 'W' },
      ],
      summary: {},
    })

    const result = await computeLeaveImpact(leaveRecord({ leaveDates: '1-3 Feb 2027' }))

    assert.equal(result.coverage.totalAffectedWorkingDays, 3)
    assert.equal(result.coverage.daysUnderstaffedAfter, 1)
    assert.equal(result.risk.level, 'Yellow')
    assert.equal(result.recommendation.decision, 'Approve with Caution')
    assert.match(result.recommendation.reasons[0], /1 of 3 affected working day/)
  })
})

describe('computeLeaveImpact — cover found but would breach the 50h/week roster threshold', () => {
  it('demotes to Approve with Caution and surfaces an overtime warning', async () => {
    const leaveDate = '2027-03-17'
    const weekStart = mondayOf(leaveDate)
    const weekDates = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
    const busyDates = weekDates.filter((d) => d !== leaveDate).slice(0, 5)

    await Staff.create([
      { id: 'S-D1', name: 'Test Driver', phone: '65000001', role: 'Driver' },
      { id: 'S-D9', name: 'Dana Nine', phone: '65000009', role: 'Driver' },
      { id: 'S-P1', name: 'Pat Medic', phone: '65000011', role: 'Paramedic' },
    ])

    const driverRows = [
      // Already manually assigned — real subs, not a simulated match.
      { date: leaveDate, day: 'x', D1: 'W', D9: '', subs: { D1: { staffId: 'S-D9', name: 'Dana Nine' } } },
      ...busyDates.map((date) => ({ date, day: 'x', D1: '', D9: '', subs: { D2: { staffId: 'S-D9', name: 'Dana Nine' } } })),
    ]
    await Roster.create({
      year: Number(leaveDate.slice(0, 4)), month: Number(leaveDate.slice(5, 7)), role: 'Driver', status: 'draft',
      slotMap: { D1: { staffId: 'S-D1', name: 'Test Driver', phone: '65000001' }, D9: { staffId: 'S-D9', name: 'Dana Nine', phone: '65000009' } },
      roster: driverRows,
      summary: {},
    })
    await Roster.create({
      year: Number(leaveDate.slice(0, 4)), month: Number(leaveDate.slice(5, 7)), role: 'Paramedic', status: 'draft',
      slotMap: { D1: { staffId: 'S-P1', name: 'Pat Medic', phone: '65000011' } },
      roster: [{ date: leaveDate, day: 'x', D1: 'W' }],
      summary: {},
    })

    const result = await computeLeaveImpact(leaveRecord({ leaveDates: `${Number(leaveDate.slice(8, 10))} Mar 2027` }))

    assert.equal(result.coverage.daysUnderstaffedAfter, 0) // cover WAS found
    assert.equal(result.risk.level, 'Green')               // coverage-wise, fully crewed
    assert.equal(result.recommendation.decision, 'Approve with Caution')
    assert.ok(result.warnings.some((w) => /roster threshold/.test(w.message)))
    // 45 coverage + 0 bench (S-D9 is already committed as this day's cover, so shows unavailable) + 20 no-high-conflict + 0 overtime (breach) + 10 document
    assert.equal(result.recommendation.confidenceScore, 75)
  })
})
