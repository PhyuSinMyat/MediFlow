import { describe, it, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

// ---------------------------------------------------------------------------
// Smart Conflict scan <-> pre-publish validator alignment.
//
// The Monthly Schedule has two independent readers of the same roster:
//   • rotaConflictService.detectRosterConflicts  — the Smart Conflict scan
//   • rosterValidationService.validateRosterForPublish — the publish gate
//
// They used to answer the same questions differently, which is what made the
// Conflict Center behave erratically. These tests pin the three fixes:
//
//   1. A slot with a substitute in row.subs is treated as COVERED by both,
//      via the shared coverFor() predicate. The scan still records the
//      disruption (the Director keeps full visibility) but as Low severity
//      and — critically — NOT reopenable, so resolving it by assigning a
//      replacement actually sticks. Previously the detector ignored subs
//      entirely, so the next scan reopened the conflict that had just been
//      resolved, and the only two actions that made an Understaffed Crew stay
//      closed were `ignore` and `override` — the two that change nothing.
//
//   2. Overtime Breach counts one 10h shift per staff member per DATE, not
//      per slot, in BOTH files. A double-booked person is one Double Booking,
//      not 20h of phantom overtime, and the scan and the validator no longer
//      produce different weekly totals for the same roster.
//
//   3. A Mon-Sun week that straddles a month boundary gets its FULL total no
//      matter which month triggered the scan — the scan loads the adjacent
//      months for the hours pass. It used to see only the in-month slice, so
//      a genuine 6-shift breach in such a week was invisible to both months.
//
// Same isolation convention as the other DB-backed suites here: MONGODB_URI /
// MONGO_URI are cleared so connectDB() falls back to its own ephemeral
// mongodb-memory-server instance.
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
const { validateRosterForPublish } = await import('../../src/services/rosterValidationService.js')
const { resolveConflict } = await import('../../src/services/conflictResolutionService.js')
const { buildOpenConflictBlocklist } = await import('../../src/services/rotaService.js')
const {
  buildWorkedDaysByStaff, weeklyTotalsByStaff, coverFor, ambulanceForSlot, weekOverlapsMonth,
} = await import('../../src/services/rosterShiftFacts.js')

// Far-future months so "only future days are actionable" is deterministic
// regardless of when the suite runs.
const YEAR = 2999
const MONTH = 3
const DATE = '2999-03-11' // a Thursday

const DRV = { id: 'S-D1', name: 'Drv One', phone: '65000001', role: 'Driver' }
const MED = { id: 'S-P1', name: 'Med One', phone: '65000011', role: 'Paramedic' }
const MED2 = { id: 'S-P2', name: 'Med Two', phone: '65000012', role: 'Paramedic' }

function rosterDoc(role, roster, slotMap, { year = YEAR, month = MONTH } = {}) {
  return { year, month, role, status: 'draft', summary: { generated: true }, slotMap, roster }
}
const slot1 = (person) => ({ D1: { staffId: person.id, name: person.name, phone: person.phone } })

// resolveConflict() applies the schedule change and writes the audit row; the
// controller is what flips the Conflict document to "resolved" afterwards
// (see conflictController.resolve). Replicated here so these tests exercise
// the same end state a real Director action produces.
async function resolveAs(conflict, action, opts = {}) {
  const result = await resolveConflict(conflict, action, { resolvedBy: 'test', ...opts })
  if (!result.skipHistory) {
    await Conflict.findOneAndUpdate(
      { id: conflict.id },
      { status: 'resolved', resolvedAt: new Date(), resolvedBy: 'test', resolutionAction: action },
    )
  }
  return result
}

before(async () => {
  delete process.env.MONGODB_URI
  delete process.env.MONGO_URI
  await connectDB()
})
after(async () => { await disconnectDB() })
beforeEach(async () => {
  await Staff.deleteMany({})
  await Roster.deleteMany({})
  await Conflict.deleteMany({})
  await ConflictHistory.deleteMany({})
  await DecisionLog.deleteMany({})
  await LeaveRequest.deleteMany({})
})

/* ── 1. Covered vs uncovered gaps ─────────────────────────────────────── */

describe('Understaffed Crew — the scan and the publish gate agree on "covered"', () => {
  it('an UNCOVERED gap is Medium, blocks publishing, and is marked not-covered', async () => {
    await Staff.create([DRV, MED])
    await Roster.create(rosterDoc('Driver', [{ date: DATE, day: 'Thu', D1: 'W' }], slot1(DRV)))
    await Roster.create(rosterDoc('Paramedic', [{ date: DATE, day: 'Thu', D1: '' }], slot1(MED)))

    await detectRosterConflicts(YEAR, MONTH)
    const [conflict] = await Conflict.find({ type: 'Understaffed Crew' }).lean()

    assert.equal(conflict.severity, 'Medium')
    assert.equal(conflict.meta.covered, false)

    const result = await validateRosterForPublish(YEAR, MONTH)
    assert.equal(result.checks.find((c) => c.key === 'ambulanceOperational').pass, false)
    assert.equal(result.readyToPublish, false)
  })

  it('a COVERED gap is Low, and publishing is no longer blocked by it', async () => {
    await Staff.create([DRV, MED, MED2])
    await Roster.create(rosterDoc('Driver', [{ date: DATE, day: 'Thu', D1: 'W' }], slot1(DRV)))
    await Roster.create(rosterDoc('Paramedic', [
      { date: DATE, day: 'Thu', D1: '', subs: { D1: { staffId: MED2.id, name: MED2.name } } },
    ], slot1(MED)))

    await detectRosterConflicts(YEAR, MONTH)
    const [conflict] = await Conflict.find({ type: 'Understaffed Crew' }).lean()

    // Still recorded — the Director sees every leave-caused disruption — but
    // as the lower-severity "already dealt with" variant.
    assert.equal(conflict.severity, 'Low')
    assert.equal(conflict.meta.covered, true)
    assert.match(conflict.shift1, /crewed alongside a one-off cover/)

    const result = await validateRosterForPublish(YEAR, MONTH)
    assert.equal(result.checks.find((c) => c.key === 'ambulanceOperational').pass, true)
  })

  it('resolving by assigning a replacement STICKS — the next scan does not reopen it', async () => {
    await Staff.create([DRV, MED, MED2])
    await Roster.create(rosterDoc('Driver', [{ date: DATE, day: 'Thu', D1: 'W' }], slot1(DRV)))
    await Roster.create(rosterDoc('Paramedic', [{ date: DATE, day: 'Thu', D1: '' }], slot1(MED)))

    await detectRosterConflicts(YEAR, MONTH)
    const [before] = await Conflict.find({ type: 'Understaffed Crew' }).lean()
    assert.equal(before.status, 'open')

    // The Director picks a replacement. resolveUnderstaffedCrew writes
    // row.subs and deliberately leaves the cell alone — the holder genuinely
    // isn't working — which is exactly the state the detector used to be
    // blind to.
    await resolveAs(before, 'assign_candidate', { staffId: MED2.id })
    assert.equal((await Conflict.findOne({ id: before.id }).lean()).status, 'resolved')

    await detectRosterConflicts(YEAR, MONTH)

    const after = await Conflict.findOne({ id: before.id }).lean()
    assert.equal(after.status, 'resolved', 'a resolved-and-now-covered gap must not reopen')
    assert.equal(after.severity, 'Low')
    assert.equal(after.meta.covered, true)
    assert.equal(await Conflict.countDocuments({ type: 'Understaffed Crew' }), 1) // never duplicated
  })

  it('reopens again if the cover is later removed — a genuine recurrence still surfaces', async () => {
    await Staff.create([DRV, MED, MED2])
    await Roster.create(rosterDoc('Driver', [{ date: DATE, day: 'Thu', D1: 'W' }], slot1(DRV)))
    await Roster.create(rosterDoc('Paramedic', [{ date: DATE, day: 'Thu', D1: '' }], slot1(MED)))

    await detectRosterConflicts(YEAR, MONTH)
    const [conflict] = await Conflict.find({ type: 'Understaffed Crew' }).lean()
    await resolveAs(conflict, 'assign_candidate', { staffId: MED2.id })

    // Someone strips the substitute back out of the roster.
    const doc = await Roster.findOne({ year: YEAR, month: MONTH, role: 'Paramedic' })
    doc.roster[0].subs = {}
    doc.markModified('roster')
    await doc.save()

    await detectRosterConflicts(YEAR, MONTH)

    const after = await Conflict.findOne({ id: conflict.id }).lean()
    assert.equal(after.status, 'open', 'an uncovered gap is reopenable again')
    assert.equal(after.severity, 'Medium')
    assert.equal(after.meta.covered, false)
  })
})

/* ── 2. One shared hours calculation ──────────────────────────────────── */

describe('Overtime hours — counted per DATE, identically by both readers', () => {
  it('a person on two slots the same day is 10h, not 20h', () => {
    const doc = {
      slotMap: {
        D1: { staffId: DRV.id, name: DRV.name },
        D2: { staffId: DRV.id, name: DRV.name },
      },
      roster: [{ date: DATE, day: 'Thu', D1: 'W', D2: 'W' }],
    }
    const worked = buildWorkedDaysByStaff([{ role: 'Driver', doc }])

    assert.equal(worked[DRV.id].length, 1, 'one chargeable shift for the day')
    assert.deepEqual(worked[DRV.id][0].alsoSlots, ['D2'], 'the duplicate slot is still recorded')
    assert.equal(weeklyTotalsByStaff(worked)[DRV.id][Object.keys(weeklyTotalsByStaff(worked)[DRV.id])[0]].hours, 10)
  })

  it('a slot holder who is also subbed onto their own slot is not double-counted', () => {
    const doc = {
      slotMap: { D1: { staffId: DRV.id, name: DRV.name } },
      roster: [{ date: DATE, day: 'Thu', D1: 'W', subs: { D1: { staffId: DRV.id, name: DRV.name } } }],
    }
    const worked = buildWorkedDaysByStaff([{ role: 'Driver', doc }])
    assert.equal(worked[DRV.id].length, 1)
  })

  it('a double-booked week produces a Double Booking but no phantom Overtime Breach', async () => {
    // 5 working days, the person duplicated onto a second ambulance on each.
    // Per-slot counting made that 100h (a "breach"); per-date it is 50h, which
    // is exactly at the limit and therefore not a breach at all.
    const dates = ['2999-03-11', '2999-03-12', '2999-03-13', '2999-03-14', '2999-03-15'] // Mon-Fri
    await Staff.create(DRV)
    await Roster.create(rosterDoc('Driver',
      dates.map((date) => ({ date, day: 'x', D1: 'W', D2: 'W' })),
      { D1: { staffId: DRV.id, name: DRV.name }, D2: { staffId: DRV.id, name: DRV.name } },
    ))

    await detectRosterConflicts(YEAR, MONTH)

    assert.equal(await Conflict.countDocuments({ type: 'Overtime Breach' }), 0)
    assert.equal(await Conflict.countDocuments({ type: 'Double Booking' }), dates.length)
  })

  it('the scan and the publish gate report the same weekly total for one roster', async () => {
    const dates = ['2999-03-11', '2999-03-12', '2999-03-13', '2999-03-14', '2999-03-15', '2999-03-16'] // Mon-Sat
    await Staff.create(DRV)
    await Roster.create(rosterDoc('Driver',
      dates.map((date) => ({ date, day: 'x', D1: 'W' })),
      slot1(DRV),
    ))

    await detectRosterConflicts(YEAR, MONTH)
    const breach = await Conflict.findOne({ type: 'Overtime Breach' }).lean()
    assert.equal(breach.meta.totalHours, 60) // 6 x 10h

    const result = await validateRosterForPublish(YEAR, MONTH)
    const hours = result.checks.find((c) => c.key === 'weeklyHoursWithinLimit')
    assert.equal(hours.pass, false)
    assert.match(hours.failures[0].detail, /60h/) // the same number, not 120h
  })
})

/* ── 3. Weeks that straddle a month boundary ──────────────────────────── */

describe('Overtime Breach — a week spanning two months', () => {
  // 1 May 2999 is a Wednesday, so the Mon-Sun week containing it starts on
  // Monday 29 April and runs 29 Apr - 5 May. Two of these six
  // shifts fall in April and four in May, so neither month's scan could see
  // the 60h breach when each only counted its own slice (20h and 40h — both
  // comfortably under the 50h limit).
  const WEEK_START = '2999-04-29'
  const aprilDays = ['2999-04-29', '2999-04-30']
  const mayDays = ['2999-05-01', '2999-05-02', '2999-05-03', '2999-05-04']

  async function seedStraddlingWeek() {
    await Staff.create(DRV)
    await Roster.create(rosterDoc('Driver', aprilDays.map((date) => ({ date, day: 'x', D1: 'W' })), slot1(DRV), { month: 4 }))
    await Roster.create(rosterDoc('Driver', mayDays.map((date) => ({ date, day: 'x', D1: 'W' })), slot1(DRV), { month: 5 }))
  }

  it('weekOverlapsMonth claims the week for both months', () => {
    assert.equal(weekOverlapsMonth(WEEK_START, 2999, 4), true)
    assert.equal(weekOverlapsMonth(WEEK_START, 2999, 5), true)
    assert.equal(weekOverlapsMonth(WEEK_START, 2999, 6), false)
  })

  it('sees the full 60h from the APRIL scan, which only holds 2 of the 6 shifts', async () => {
    await seedStraddlingWeek()
    await detectRosterConflicts(2999, 4)
    const breach = await Conflict.findOne({ type: 'Overtime Breach' }).lean()
    assert.ok(breach, 'the breach must be detected, not lost to the month boundary')
    assert.equal(breach.meta.totalHours, 60)
    assert.equal(breach.meta.weekStart, WEEK_START)
  })

  it('sees the same 60h from the MAY scan, on one record, not two', async () => {
    await seedStraddlingWeek()
    await detectRosterConflicts(2999, 4)
    await detectRosterConflicts(2999, 5)

    const breaches = await Conflict.find({ type: 'Overtime Breach' }).lean()
    assert.equal(breaches.length, 1, 'the two months must agree on one record, not flap between two totals')
    assert.equal(breaches[0].meta.totalHours, 60)
    assert.equal(breaches[0].status, 'open')
  })

  it('either month can clear the week once it drops back under the limit', async () => {
    await seedStraddlingWeek()
    await detectRosterConflicts(2999, 4)
    assert.equal(await Conflict.countDocuments({ type: 'Overtime Breach', status: 'open' }), 1)

    // Drop one May shift — 50h is at the limit, not over it.
    const may = await Roster.findOne({ year: 2999, month: 5, role: 'Driver' })
    may.roster[0].D1 = ''
    may.markModified('roster')
    await may.save()

    // Scanned from MAY, even though APRIL is the month that first wrote it.
    await detectRosterConflicts(2999, 5)

    const breach = await Conflict.findOne({ type: 'Overtime Breach' }).lean()
    assert.equal(breach.status, 'resolved', 'a straddling week must be clearable from either month')
  })
})

/* ── 4. Conflict blocklist keyed on staffId ───────────────────────────── */

describe('buildOpenConflictBlocklist — identity, not display name', () => {
  it('blocks the real staffId behind a named conflict', async () => {
    await Staff.create(MED)
    await Conflict.create({
      id: 'X-1', type: 'Double Booking', staff: MED.name, shift1: 'a', shift2: 'b',
      date: DATE, severity: 'High', status: 'open',
    })
    const blocked = await buildOpenConflictBlocklist(YEAR, MONTH)
    assert.ok(blocked[DATE].has(MED.id))
  })

  it('a unit-label conflict blocks nobody instead of poisoning the set', async () => {
    await Staff.create(MED)
    await Conflict.create({
      id: 'X-2', type: 'Understaffed Crew', staff: `${ambulanceForSlot(4)} crew`,
      shift1: 'a', shift2: 'b', date: DATE, severity: 'Medium', status: 'open',
    })
    const blocked = await buildOpenConflictBlocklist(YEAR, MONTH)
    // The old name-keyed version added the literal string "AMB-04 crew", which
    // matched no staffId and silently blocked nothing while looking populated.
    assert.equal(blocked[DATE], undefined)
  })

  it('prefers meta.staffId when the detector recorded one', async () => {
    await Staff.create([MED, { ...MED2, name: MED.name }]) // deliberately duplicated name
    await Conflict.create({
      id: 'X-3', type: 'Overtime Breach', staff: MED.name, shift1: 'a', shift2: 'b',
      date: DATE, severity: 'High', status: 'open', meta: { staffId: MED2.id },
    })
    const blocked = await buildOpenConflictBlocklist(YEAR, MONTH)
    assert.ok(blocked[DATE].has(MED2.id))
    assert.equal(blocked[DATE].has(MED.id), false, 'the unambiguous id wins over the shared name')
  })
})

/* ── 5. The shared predicate itself ───────────────────────────────────── */

describe('coverFor — the single predicate both readers use', () => {
  it('returns the substitute when one is assigned', () => {
    const row = { D1: '', subs: { D1: { staffId: MED2.id, name: MED2.name } } }
    assert.equal(coverFor(row, 'D1').staffId, MED2.id)
  })

  it('returns null for an empty slot, a missing subs map, and a missing row', () => {
    assert.equal(coverFor({ D1: '', subs: {} }, 'D1'), null)
    assert.equal(coverFor({ D1: '' }, 'D1'), null)
    assert.equal(coverFor(undefined, 'D1'), null)
  })
})
