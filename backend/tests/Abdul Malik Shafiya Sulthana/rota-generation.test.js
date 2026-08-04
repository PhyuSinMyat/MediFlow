import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

// ---------------------------------------------------------------------------
// Auto-Rota generation — PURE unit tests (no database, no network).
//
// Everything tested here is deterministic logic from the rota feature:
//   rotaService.generateRoster / calculateSummary / ambulanceForSlot / shiftForDate
//   rotaUtils.getISOWeek / getDayName / getWorkingGroup / getGroupMembers
//   rotaLeaveDates.parseLeaveDates
//   rotaHolidayService.allocatePublicHolidays  (given an injected holiday list)
//   restPolicyService offset helpers (pure exports)
//
// None of these touch MongoDB, so no connection is needed — the functions are
// imported and called directly.
// ---------------------------------------------------------------------------

const {
  generateRoster, calculateSummary, calculateFullSummary, ambulanceForSlot, shiftForDate,
} = await import('../../src/services/rotaService.js')
const {
  getISOWeek, getDayName, getWorkingGroup, getGroupMembers,
} = await import('../../utils/rotaUtils.js')
const { parseLeaveDates } = await import('../../utils/rotaLeaveDates.js')
const { allocatePublicHolidays } = await import('../../src/services/rotaHolidayService.js')
const {
  offsetsToPolicy, offsetLabel, DEFAULT_REST_OFFSETS, VALID_REST_OFFSETS,
  currentMonthKey, nextMonthKey,
} = await import('../../src/services/restPolicyService.js')

const row = (roster, date) => roster.find((r) => r.date === date)

describe('rotaUtils — date & group helpers', () => {
  it('getDayName returns the 3-letter weekday', () => {
    assert.equal(getDayName(new Date(2026, 6, 1)), 'Wed') // 1 Jul 2026 is a Wednesday
    assert.equal(getDayName(new Date(2026, 6, 11)), 'Sat')
  })

  it('getWorkingGroup cycles 1..4 by ISO week', () => {
    assert.equal(getWorkingGroup(1), 1)
    assert.equal(getWorkingGroup(4), 4)
    assert.equal(getWorkingGroup(5), 1) // wraps back to group 1
    assert.equal(getWorkingGroup(6), 2)
  })

  it('getGroupMembers pairs slots 1-8; group 9/standby has none', () => {
    assert.deepEqual(getGroupMembers(1), [1, 2])
    assert.deepEqual(getGroupMembers(4), [7, 8])
    assert.deepEqual(getGroupMembers(5), []) // no such group
  })

  it('getISOWeek is stable for a known date', () => {
    // 1 Jul 2026 falls in ISO week 27.
    assert.equal(getISOWeek(new Date(2026, 6, 1)), 27)
  })
})

describe('rotaService — ambulance & shift helpers', () => {
  it('ambulanceForSlot maps slot n to AMB-0n', () => {
    assert.equal(ambulanceForSlot(1), 'AMB-01')
    assert.equal(ambulanceForSlot(9), 'AMB-09')
  })

  it('shiftForDate is the fixed 10-hour day shift', () => {
    assert.deepEqual(shiftForDate('2026-07-15'), { start: '08:00', end: '18:00' })
  })
})

describe('generateRoster — shape & weekday working', () => {
  it('produces one row per day with all 9 slots', () => {
    const roster = generateRoster(2026, 7) // July has 31 days
    assert.equal(roster.length, 31)
    const r = row(roster, '2026-07-01')
    assert.equal(r.day, 'Wed')
    for (let n = 1; n <= 9; n++) assert.ok('D' + n in r)
  })

  it('marks a normal weekday as working for every slot', () => {
    const roster = generateRoster(2026, 7)
    const wed = row(roster, '2026-07-01') // Wednesday, not near a weekend edge
    for (let n = 1; n <= 9; n++) assert.equal(wed['D' + n], 'W')
  })
})

describe('generateRoster — default weekend rest (Thursday + Friday before)', () => {
  // 11-12 Jul 2026 is a Sat/Sun worked by group 4 (slots D7, D8).
  //
  // The default used to be Friday-before (-1) + Monday-after (+2), but "+2"
  // lands in the FOLLOWING Mon-Sun week, so it never reduced the week the crew
  // actually worked the weekend in: Mon-Thu + Sat + Sun = 6 working days (60h),
  // a structural Overtime Breach every time a crew rotated onto weekend duty
  // (ROSTER_MAX_WEEKLY_HOURS is 50). Both offsets now fall before the same
  // Saturday, so that week nets 5 working days like every other week.
  it('the weekend crew works Sat+Sun and rests the Thursday + Friday before', () => {
    const roster = generateRoster(2026, 7) // default offsets [-2, -1]
    assert.equal(row(roster, '2026-07-11').D7, 'W')  // Saturday — working
    assert.equal(row(roster, '2026-07-12').D7, 'W')  // Sunday — working
    assert.equal(row(roster, '2026-07-09').D7, '')   // Thursday before — rest
    assert.equal(row(roster, '2026-07-10').D7, '')   // Friday before — rest
    assert.equal(row(roster, '2026-07-13').D7, 'W')  // Monday after — back to work
  })

  // The whole point of the offset change: nobody is scheduled more than anyone
  // else. Guards against a future policy tweak silently reintroducing a 60h
  // week for whichever group happens to be on weekend duty.
  it('every slot gets the SAME number of working days in every full week', () => {
    const roster = generateRoster(2026, 7)
    const weeks = {}
    for (const r of roster) {
      const d = new Date(r.date + 'T00:00:00')
      const day = d.getDay()
      d.setDate(d.getDate() + ((day === 0 ? -6 : 1) - day))
      const key = d.toISOString().slice(0, 10)
      for (let n = 1; n <= 9; n++) {
        if (r['D' + n] === 'W') ((weeks[key] ??= {})['D' + n] ??= 0, weeks[key]['D' + n]++)
      }
    }
    for (const [weekStart, slots] of Object.entries(weeks)) {
      const counts = Array.from({ length: 9 }, (_, i) => slots['D' + (i + 1)] || 0)
      assert.equal(new Set(counts).size, 1, `week of ${weekStart} is uneven: ${counts.join(',')}`)
      assert.ok(counts[0] * 10 <= 50, `week of ${weekStart} schedules ${counts[0] * 10}h, over the 50h cap`)
    }
  })

  it('a custom policy (Mon+Tue after) shifts the rest days accordingly', () => {
    const roster = generateRoster(2026, 7, [2, 3]) // Monday(+2) + Tuesday(+3) after
    assert.equal(row(roster, '2026-07-11').D7, 'W')  // still works the weekend
    assert.equal(row(roster, '2026-07-13').D7, '')   // Monday after — rest
    assert.equal(row(roster, '2026-07-14').D7, '')   // Tuesday after — rest
    assert.equal(row(roster, '2026-07-10').D7, 'W')  // Friday before now a working day
  })
})

describe('calculateSummary / calculateFullSummary', () => {
  const roster = [
    { date: '2026-07-01', day: 'Wed', D1: 'W', D2: 'PH' },
    { date: '2026-07-02', day: 'Thu', D1: 'W', D2: 'L' },
    { date: '2026-07-03', day: 'Fri', D1: '',  D2: 'W' },
  ]

  it('counts working vs off days per slot', () => {
    const s = calculateSummary(roster)
    assert.equal(s.D1.workingDays, 2)
    assert.equal(s.D1.offDays, 1)
  })

  it('the full summary also counts PH and leave days', () => {
    const s = calculateFullSummary(roster)
    assert.equal(s.D2.phDays, 1)
    assert.equal(s.D2.leaveDays, 1)
    assert.equal(s.D2.workingDays, 1)
  })
})

describe('rotaHolidayService — public-holiday allocation', () => {
  it('with no holidays the roster has zero PH cells', () => {
    const roster = generateRoster(2026, 7, DEFAULT_REST_OFFSETS, [])
    const phCount = roster.reduce((n, r) =>
      n + [1,2,3,4,5,6,7,8,9].filter((i) => r['D' + i] === 'PH').length, 0)
    assert.equal(phCount, 0)
  })

  it('allocating one holiday marks group-1 members off on the first Tuesday', () => {
    const roster = generateRoster(2026, 7, DEFAULT_REST_OFFSETS, [])
    allocatePublicHolidays(roster, 2026, 7, [{ date: '2026-07-15', name: 'Test Holiday' }])
    // Flexible allocation gives group 1 ({D1,D2}) the 1st Tuesday (7 Jul 2026).
    assert.equal(row(roster, '2026-07-07').D1, 'PH')
    assert.equal(row(roster, '2026-07-07').D2, 'PH')
  })
})

describe('rotaLeaveDates — parseLeaveDates', () => {
  it('parses a single "10 Jul 2026" date', () => {
    assert.deepEqual(parseLeaveDates('10 Jul 2026'), ['2026-07-10'])
  })
  it('parses an ISO date', () => {
    assert.deepEqual(parseLeaveDates('2026-07-10'), ['2026-07-10'])
  })
  it('expands a "10-12 Jul 2026" range into every day', () => {
    assert.deepEqual(parseLeaveDates('10-12 Jul 2026'), ['2026-07-10', '2026-07-11', '2026-07-12'])
  })
  it('expands an ISO range with "to"', () => {
    assert.deepEqual(parseLeaveDates('2026-07-10 to 2026-07-12'), ['2026-07-10', '2026-07-11', '2026-07-12'])
  })
  it('returns [] for an unparseable string', () => {
    assert.deepEqual(parseLeaveDates('sometime next week'), [])
    assert.deepEqual(parseLeaveDates(''), [])
  })
})

describe('restPolicyService — rest-day offset helpers (pure)', () => {
  it('the default is Thursday-before (-2) + Friday-before (-1)', () => {
    // Both before the same Saturday, so the weekend week nets 5 working days
    // (50h) instead of the 6 (60h) the old [-1, 2] default produced.
    assert.deepEqual(DEFAULT_REST_OFFSETS, [-2, -1])
  })

  it('offsetLabel names the weekday and which side of the weekend it is', () => {
    assert.equal(offsetLabel(-1), 'Friday (before weekend)')
    assert.equal(offsetLabel(2), 'Monday (after weekend)')
    assert.equal(offsetLabel(-5), 'Monday (before weekend)')
    assert.equal(offsetLabel(6), 'Friday (after weekend)')
  })

  it('offsetsToPolicy drops the worked weekend (0,+1) and out-of-range offsets', () => {
    const { offsets } = offsetsToPolicy([0, 1, 7, -1, 2, -1]) // 0,1 = Sat/Sun, 7 invalid, -1 duped
    assert.deepEqual(offsets, [-1, 2])
  })

  it('offsetsToPolicy orders chronologically around the weekend with labels', () => {
    const { offsets, labels } = offsetsToPolicy([3, -2]) // Tue-after + Thu-before
    assert.deepEqual(offsets, [-2, 3])
    assert.deepEqual(labels, ['Thursday (before weekend)', 'Tuesday (after weekend)'])
  })

  it('VALID_REST_OFFSETS never contains the worked weekend days', () => {
    assert.ok(!VALID_REST_OFFSETS.includes(0))
    assert.ok(!VALID_REST_OFFSETS.includes(1))
  })

  it('nextMonthKey is a valid YYYY-MM strictly after the current month', () => {
    assert.match(nextMonthKey(), /^\d{4}-(0[1-9]|1[0-2])$/)
    assert.ok(nextMonthKey() > currentMonthKey())
  })
})
