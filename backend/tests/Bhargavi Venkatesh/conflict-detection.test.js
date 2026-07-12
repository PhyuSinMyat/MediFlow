import { describe, it, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

// ---------------------------------------------------------------------------
// Conflict Detection — rotaConflictService.detectRosterConflicts (the
// primary, previously-untested detector against the Monthly Schedule) and
// conflictResolutionService.resolveConflict.
//
// Same isolation convention as leave-impact.test.js: MONGODB_URI/MONGO_URI
// are cleared so connectDB() (src/db.js) falls back to its own ephemeral
// mongodb-memory-server instance — every fixture created here lives only in
// that throwaway instance and disappears when the process exits.
// ---------------------------------------------------------------------------

delete process.env.MONGODB_URI
delete process.env.MONGO_URI

const { connectDB, disconnectDB } = await import('../../src/db.js')
const { default: Staff } = await import('../../src/models/Staff.js')
const { default: Roster } = await import('../../src/models/Roster.js')
const { default: Conflict } = await import('../../src/models/Conflict.js')
const { default: ConflictHistory } = await import('../../src/models/ConflictHistory.js')
const { default: DecisionLog } = await import('../../src/models/DecisionLog.js')
const { default: LeaveRequest } = await import('../../src/models/LeaveRequest.js')
const { detectRosterConflicts } = await import('../../src/services/rotaConflictService.js')
const { resolveConflict } = await import('../../src/services/conflictResolutionService.js')

// Local-time date-component arithmetic — same rule leave-impact.test.js
// follows (never toISOString() after local-time parsing).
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

const YEAR = 2027
const MONTH = 5
const DATE = '2027-05-12'

function driverRoster(overrides = {}) {
  return {
    year: YEAR, month: MONTH, role: 'Driver', status: 'draft',
    slotMap: {}, roster: [], summary: {},
    ...overrides,
  }
}
function paramedicRoster(overrides = {}) {
  return {
    year: YEAR, month: MONTH, role: 'Paramedic', status: 'draft',
    slotMap: {}, roster: [], summary: {},
    ...overrides,
  }
}

before(async () => {
  // Re-delete immediately before connecting: importing conflictResolutionService.js
  // above transitively pulls in whatsappService.js -> config/env.js, whose
  // dotenv.config() call repopulates process.env from the real .env file for
  // any key that isn't currently set — including these two, which were
  // deleted (not just falsy) at the top of this file. Without this second
  // delete, connectDB() would silently connect to the real Atlas database
  // and beforeEach()'s deleteMany() calls below would wipe it.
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
  await ConflictHistory.deleteMany({})
  await DecisionLog.deleteMany({})
  await LeaveRequest.deleteMany({})
})

describe('detectRosterConflicts — Double Booking', () => {
  it('flags a leave-clash: staff rostered "W" despite approved leave', async () => {
    await Staff.create({ id: 'S-D1', name: 'Test Driver', phone: '65000001', role: 'Driver' })
    await LeaveRequest.create({
      id: 'LR-1', phone: '65000001', fullName: 'Test Driver', role: 'Driver',
      leaveDates: '12 May 2027', ambulance: 'AMB-01', leaveType: 'Annual Leave',
      status: 'approved', submittedAt: new Date('2027-05-01'), approvedAt: new Date('2027-05-02'),
    })
    await Roster.create(driverRoster({
      slotMap: { D1: { staffId: 'S-D1', name: 'Test Driver', phone: '65000001' } },
      roster: [{ date: DATE, day: 'Wed', D1: 'W' }],
    }))

    const result = await detectRosterConflicts(YEAR, MONTH)
    assert.ok(result.newConflicts >= 1)

    const conflicts = await Conflict.find({ type: 'Double Booking', staff: 'Test Driver' }).lean()
    assert.equal(conflicts.length, 1)
    assert.equal(conflicts[0].severity, 'High')
    assert.equal(conflicts[0].status, 'open')
    assert.match(conflicts[0].shift2, /Approved leave/)
  })

  it('flags a cross-ambulance duplicate — same staff worked into 2+ slots the same day', async () => {
    await Staff.create([
      { id: 'S-D1', name: 'Driver One', phone: '65000001', role: 'Driver' },
      { id: 'S-D2', name: 'Driver Two', phone: '65000002', role: 'Driver' },
      { id: 'S-D3', name: 'Driver Three', phone: '65000003', role: 'Driver' },
    ])
    await Roster.create(driverRoster({
      slotMap: {
        D1: { staffId: 'S-D1', name: 'Driver One', phone: '65000001' },
        D2: { staffId: 'S-D2', name: 'Driver Two', phone: '65000002' },
      },
      // Driver One is the nominal D1 holder AND has been additionally
      // subbed into D2 the same day — a genuine cross-ambulance duplicate.
      roster: [{ date: DATE, day: 'Wed', D1: 'W', D2: 'W', subs: { D2: { staffId: 'S-D1', name: 'Driver One' } } }],
    }))

    await detectRosterConflicts(YEAR, MONTH)

    const doubleBooking = await Conflict.find({ type: 'Double Booking', staff: 'Driver One' }).lean()
    assert.equal(doubleBooking.length, 1)
    assert.match(doubleBooking[0].ambulance, /AMB-01.*AMB-02|AMB-02.*AMB-01/)
  })
})

describe('detectRosterConflicts — Understaffed Crew', () => {
  it('flags a gap with no substitute', async () => {
    await Staff.create([
      { id: 'S-D1', name: 'Driver One', phone: '65000001', role: 'Driver' },
      { id: 'S-P1', name: 'Medic One', phone: '65000011', role: 'Paramedic' },
    ])
    await Roster.create(driverRoster({
      slotMap: { D1: { staffId: 'S-D1', name: 'Driver One', phone: '65000001' } },
      roster: [{ date: DATE, day: 'Wed', D1: 'W' }],
    }))
    await Roster.create(paramedicRoster({
      slotMap: { D1: { staffId: 'S-P1', name: 'Medic One', phone: '65000011' } },
      roster: [{ date: DATE, day: 'Wed', D1: '' }], // Medic One off that day, nobody covering
    }))

    await detectRosterConflicts(YEAR, MONTH)

    const conflicts = await Conflict.find({ type: 'Understaffed Crew' }).lean()
    assert.equal(conflicts.length, 1)
    assert.equal(conflicts[0].severity, 'Medium')
    assert.match(conflicts[0].shift2, /Medic One is (resting|on approved leave|on public holiday)/)
    assert.doesNotMatch(conflicts[0].shift2, /covered by/)
  })

  it('still logs the gap even when a substitute is already covering, without naming who', async () => {
    await Staff.create([
      { id: 'S-D1', name: 'Driver One', phone: '65000001', role: 'Driver' },
      { id: 'S-P1', name: 'Medic One', phone: '65000011', role: 'Paramedic' },
      { id: 'S-P2', name: 'Medic Two', phone: '65000012', role: 'Paramedic' },
    ])
    await Roster.create(driverRoster({
      slotMap: { D1: { staffId: 'S-D1', name: 'Driver One', phone: '65000001' } },
      roster: [{ date: DATE, day: 'Wed', D1: 'W' }],
    }))
    await Roster.create(paramedicRoster({
      slotMap: { D1: { staffId: 'S-P1', name: 'Medic One', phone: '65000011' } },
      roster: [{ date: DATE, day: 'Wed', D1: '', subs: { D1: { staffId: 'S-P2', name: 'Medic Two' } } }],
    }))

    await detectRosterConflicts(YEAR, MONTH)

    const conflicts = await Conflict.find({ type: 'Understaffed Crew' }).lean()
    assert.equal(conflicts.length, 1)
    assert.doesNotMatch(conflicts[0].shift2, /covered by/)
  })
})

describe('detectRosterConflicts — Skill Mismatch', () => {
  it('flags a month-wide slotMap assignment where the real Staff.role no longer matches', async () => {
    // Sonia's real role is Paramedic, but she's slotted into the Driver
    // roster's D1 (e.g. after a manual edit) — a genuine skill mismatch.
    await Staff.create({ id: 'S-X1', name: 'Sonia Mismatch', phone: '65000021', role: 'Paramedic' })
    await Roster.create(driverRoster({
      slotMap: { D1: { staffId: 'S-X1', name: 'Sonia Mismatch', phone: '65000021' } },
      roster: [{ date: DATE, day: 'Wed', D1: 'W' }],
    }))

    await detectRosterConflicts(YEAR, MONTH)

    const conflicts = await Conflict.find({ type: 'Skill Mismatch', staff: 'Sonia Mismatch' }).lean()
    assert.equal(conflicts.length, 1)
    assert.match(conflicts[0].shift2, /role as Paramedic, not Driver/)
  })

  it('flags a one-off row.subs override with a mismatched role', async () => {
    await Staff.create([
      { id: 'S-D1', name: 'Driver One', phone: '65000001', role: 'Driver' },
      { id: 'S-X2', name: 'Mo Mismatch', phone: '65000022', role: 'Paramedic' },
    ])
    await Roster.create(driverRoster({
      slotMap: { D1: { staffId: 'S-D1', name: 'Driver One', phone: '65000001' } },
      roster: [{ date: DATE, day: 'Wed', D1: 'W', subs: { D2: { staffId: 'S-X2', name: 'Mo Mismatch' } } }],
    }))

    await detectRosterConflicts(YEAR, MONTH)

    const conflicts = await Conflict.find({ type: 'Skill Mismatch', staff: 'Mo Mismatch' }).lean()
    assert.equal(conflicts.length, 1)
    assert.equal(conflicts[0].date, DATE)
  })
})

describe('detectRosterConflicts — Rest Period Breach', () => {
  it('does NOT also flag a same-day cross-slot double-booking as a Rest Period Breach', async () => {
    // shiftForDate is a fixed 08:00-18:00 for every date (rotaService.js), so
    // two worked entries for the same staff member on the SAME day always
    // fully overlap (identical hours) — that's a same-time double-booking
    // (owned by the cross-ambulance Double Booking check above), never a
    // genuine "insufficient rest between two sequential shifts" case. Under
    // this app's fixed-hours model there is no way for two different-day
    // roster shifts to land under the 8h threshold either (the gap between
    // any two consecutive days is always a safe 14h) — so a real,
    // standalone Rest Period Breach can only ever come from this exact
    // same-day fixture, and it must NOT double-report as both types.
    await Staff.create([
      { id: 'S-D1', name: 'Driver One', phone: '65000001', role: 'Driver' },
      { id: 'S-D2', name: 'Driver Two', phone: '65000002', role: 'Driver' },
    ])
    await Roster.create(driverRoster({
      slotMap: {
        D1: { staffId: 'S-D1', name: 'Driver One', phone: '65000001' },
        D2: { staffId: 'S-D2', name: 'Driver Two', phone: '65000002' },
      },
      roster: [{ date: DATE, day: 'Wed', D1: 'W', D2: 'W', subs: { D2: { staffId: 'S-D1', name: 'Driver One' } } }],
    }))

    await detectRosterConflicts(YEAR, MONTH)

    const doubleBooking = await Conflict.find({ type: 'Double Booking', staff: 'Driver One' }).lean()
    assert.equal(doubleBooking.length, 1) // still correctly caught, as its own type

    const restBreach = await Conflict.find({ type: 'Rest Period Breach', staff: 'Driver One' }).lean()
    assert.equal(restBreach.length, 0) // NOT also reported as a Rest Period Breach

    const doc = await Roster.findOne({ year: YEAR, month: MONTH, role: 'Driver' }).lean()
    const row = doc.roster.find((r) => r.date === DATE)
    assert.equal(row.subs.D2.staffId, 'S-D1') // untouched — detection never mutates the schedule on its own
  })
})

describe('detectRosterConflicts — Overtime Breach', () => {
  it('flags (but does not auto-resolve) 6 shifts in one Mon-Sun week', async () => {
    const weekStart = mondayOf('2027-05-19') // arbitrary mid-month anchor, safely inside May
    const sixDays = Array.from({ length: 6 }, (_, i) => addDays(weekStart, i))

    await Staff.create({ id: 'S-D1', name: 'Driver One', phone: '65000001', role: 'Driver' })
    await Roster.create(driverRoster({
      slotMap: { D1: { staffId: 'S-D1', name: 'Driver One', phone: '65000001' } },
      roster: sixDays.map((date) => ({ date, day: 'x', D1: 'W' })),
    }))

    await detectRosterConflicts(YEAR, MONTH)

    const conflicts = await Conflict.find({ type: 'Overtime Breach', staff: 'Driver One' }).lean()
    assert.equal(conflicts.length, 1)
    assert.equal(conflicts[0].status, 'open') // no auto-resolve for this type
    assert.equal(conflicts[0].severity, 'Medium') // 60h total, 10h over the 50h roster threshold
  })
})

describe('detectRosterConflicts — idempotency', () => {
  it('does not duplicate an already-open conflict on a second scan', async () => {
    await Staff.create({ id: 'S-D1', name: 'Test Driver', phone: '65000001', role: 'Driver' })
    await LeaveRequest.create({
      id: 'LR-1', phone: '65000001', fullName: 'Test Driver', role: 'Driver',
      leaveDates: '12 May 2027', ambulance: 'AMB-01', leaveType: 'Annual Leave',
      status: 'approved', submittedAt: new Date('2027-05-01'), approvedAt: new Date('2027-05-02'),
    })
    await Roster.create(driverRoster({
      slotMap: { D1: { staffId: 'S-D1', name: 'Test Driver', phone: '65000001' } },
      roster: [{ date: DATE, day: 'Wed', D1: 'W' }],
    }))

    const first = await detectRosterConflicts(YEAR, MONTH)
    assert.ok(first.newConflicts >= 1)

    const second = await detectRosterConflicts(YEAR, MONTH)
    assert.equal(second.newConflicts, 0)

    const conflicts = await Conflict.find({ type: 'Double Booking' }).lean()
    assert.equal(conflicts.length, 1) // still exactly one, not duplicated
  })
})

describe('resolveConflict — Understaffed Crew', () => {
  it('assign_candidate writes the substitute, resolves the conflict, and logs both audit trails', async () => {
    await Staff.create([
      { id: 'S-D1', name: 'Driver One', phone: '65000001', role: 'Driver' },
      { id: 'S-P2', name: 'Medic Two', phone: '65000012', role: 'Paramedic' },
    ])
    await Roster.create(paramedicRoster({
      slotMap: {},
      roster: [{ date: DATE, day: 'Wed', D1: '' }],
    }))

    const conflict = await Conflict.create({
      id: 'C-UC-TEST', type: 'Understaffed Crew', staff: 'Driver One', ambulance: 'AMB-01',
      shift1: 'Driver One is rostered to work alone', shift2: 'Medic missing', date: DATE, severity: 'Medium',
      meta: { year: YEAR, month: MONTH, slot: 'D1', date: DATE, missingRole: 'Paramedic', presentRole: 'Driver' },
    })

    const result = await resolveConflict(conflict.toObject(), 'assign_candidate', { staffId: 'S-P2', resolvedBy: 'director@efar.com.sg' })
    assert.equal(result.scheduleFixed, true)
    assert.equal(result.newAssignment, 'Medic Two')

    const doc = await Roster.findOne({ year: YEAR, month: MONTH, role: 'Paramedic' }).lean()
    const row = doc.roster.find((r) => r.date === DATE)
    assert.equal(row.subs.D1.staffId, 'S-P2')

    const history = await ConflictHistory.find({ conflictId: 'C-UC-TEST' }).lean()
    assert.equal(history.length, 1)
    assert.equal(history[0].actionTaken, 'assign_candidate')

    const decisions = await DecisionLog.find({ sourceId: 'C-UC-TEST' }).lean()
    assert.equal(decisions.length, 1)
    assert.equal(decisions[0].decisionType, 'replacement_assigned')
    assert.equal(decisions[0].staffType, 'Paramedic')
  })
})

describe('resolveConflict — Double Booking (leave-clash)', () => {
  it('auto_resolve marks the slot on leave and assigns the standby cover if one is free', async () => {
    await Staff.create([
      { id: 'S-D1', name: 'Test Driver', phone: '65000001', role: 'Driver' },
      { id: 'S-D9', name: 'Standby Dana', phone: '65000009', role: 'Driver' },
    ])
    await Roster.create(driverRoster({
      slotMap: {
        D1: { staffId: 'S-D1', name: 'Test Driver', phone: '65000001' },
        D9: { staffId: 'S-D9', name: 'Standby Dana', phone: '65000009' },
      },
      roster: [{ date: DATE, day: 'Wed', D1: 'W', D9: '' }],
    }))

    const conflict = await Conflict.create({
      id: 'C-DB-TEST', type: 'Double Booking', staff: 'Test Driver', ambulance: 'AMB-01',
      shift1: 'Rostered to work', shift2: 'Approved leave', date: DATE, severity: 'High',
      meta: { year: YEAR, month: MONTH, slot: 'D1', date: DATE, role: 'Driver' },
    })

    const result = await resolveConflict(conflict.toObject(), 'auto_resolve', { resolvedBy: 'director@efar.com.sg' })
    assert.equal(result.scheduleFixed, true)
    assert.match(result.newAssignment, /Standby Dana covers instead/)

    const doc = await Roster.findOne({ year: YEAR, month: MONTH, role: 'Driver' }).lean()
    const row = doc.roster.find((r) => r.date === DATE)
    assert.equal(row.D1, 'L')
    assert.equal(row.subs.D1.staffId, 'S-D9')
  })
})

describe('resolveConflict — ignore/override', () => {
  it('ignore logs the decision without touching the schedule', async () => {
    const conflict = await Conflict.create({
      id: 'C-IGN-TEST', type: 'Double Booking', staff: 'Someone', ambulance: 'AMB-01',
      shift1: 'a', shift2: 'b', date: DATE, severity: 'Low',
      meta: { year: YEAR, month: MONTH, slot: 'D1', date: DATE, role: 'Driver' },
    })

    const result = await resolveConflict(conflict.toObject(), 'ignore', { resolvedBy: 'director@efar.com.sg' })
    assert.equal(result.scheduleFixed, false)
    assert.equal(result.message, 'Ignored.')

    const history = await ConflictHistory.find({ conflictId: 'C-IGN-TEST' }).lean()
    assert.equal(history.length, 1)
    assert.equal(history[0].actionTaken, 'ignore')
  })
})

describe('resolveConflict — unsupported action', () => {
  it('throws a clear error naming the conflict type', async () => {
    await Staff.create({ id: 'S-D1', name: 'Test Driver', phone: '65000001', role: 'Driver' })
    await Roster.create(driverRoster({
      slotMap: { D1: { staffId: 'S-D1', name: 'Test Driver', phone: '65000001' } },
      roster: [{ date: DATE, day: 'Wed', D1: 'W' }],
    }))
    const conflict = await Conflict.create({
      id: 'C-BAD-TEST', type: 'Double Booking', staff: 'Test Driver', ambulance: 'AMB-01',
      shift1: 'a', shift2: 'b', date: DATE, severity: 'High',
      meta: { year: YEAR, month: MONTH, slot: 'D1', date: DATE, role: 'Driver' },
    })

    await assert.rejects(
      () => resolveConflict(conflict.toObject(), 'not_a_real_action', { resolvedBy: 'director@efar.com.sg' }),
      /isn't supported for this Double Booking/
    )
  })
})
