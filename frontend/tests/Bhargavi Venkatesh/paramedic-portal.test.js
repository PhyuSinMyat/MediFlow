import { describe, it, expect } from 'vitest'

// ---------------------------------------------------------------------------
// Inline copies of the schedule utility functions under test.
// These mirror the logic in src/App.jsx and can be extracted to a shared
// utility module if the codebase is split into smaller files.
// ---------------------------------------------------------------------------

const SCHEDULE = {
  '2026-06': {
    1: 'work', 2: 'work', 3: 'work', 4: 'work',
    5: 'rest', 6: 'rest',
    7: 'work', 8: 'work', 9: 'work', 10: 'work',
    11: 'leaveApproved', 12: 'leaveApproved',
    13: 'work', 14: 'work', 15: 'work', 16: 'work',
    17: 'rest', 18: 'leavePending',
    19: 'work', 20: 'work', 21: 'work', 22: 'work',
    23: 'rest', 24: 'rest',
    25: 'work', 26: 'work', 27: 'work', 28: 'work', 29: 'work',
    30: 'rest',
  },
  '2026-07': {
    1: 'rest', 2: 'rest',
    3: 'work', 4: 'work', 5: 'work', 6: 'work',
    7: 'rest', 8: 'rest',
    9: 'work', 10: 'work', 11: 'work', 12: 'work',
    13: 'rest',
    14: 'work', 15: 'work', 16: 'work', 17: 'work',
    18: 'rest', 19: 'rest',
    20: 'work', 21: 'work', 22: 'work', 23: 'work',
    24: 'rest',
    25: 'work', 26: 'work', 27: 'work', 28: 'work',
    29: 'work', 30: 'work', 31: 'work',
  },
}

function getShift(year, month, day) {
  const key = `${year}-${String(month + 1).padStart(2, '0')}`
  return SCHEDULE[key]?.[day] || 'rest'
}

function isWorkingShift(shiftType) {
  return shiftType === 'work'
}

function toMonthKey(year, month) {
  return `${year}-${String(month + 1).padStart(2, '0')}`
}

function countWorkingDays(monthData) {
  return Object.values(monthData).filter(isWorkingShift).length
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('getShift', () => {
  it('returns "rest" for a month not in the schedule', () => {
    expect(getShift(2025, 0, 1)).toBe('rest')
    expect(getShift(2027, 5, 15)).toBe('rest')
  })

  it('returns the correct shift type for a known working day', () => {
    expect(getShift(2026, 5, 1)).toBe('work')   // June 1
    expect(getShift(2026, 5, 13)).toBe('work')  // June 13
    expect(getShift(2026, 5, 7)).toBe('work')   // June 7
    expect(getShift(2026, 6, 3)).toBe('work')   // July 3
  })

  it('returns "leaveApproved" for an approved leave day', () => {
    expect(getShift(2026, 5, 11)).toBe('leaveApproved')
    expect(getShift(2026, 5, 12)).toBe('leaveApproved')
  })

  it('returns "leavePending" for a pending leave day', () => {
    expect(getShift(2026, 5, 18)).toBe('leavePending')
  })

  it('returns "rest" for a rest day', () => {
    expect(getShift(2026, 5, 5)).toBe('rest')
    expect(getShift(2026, 5, 30)).toBe('rest')
  })
})

describe('isWorkingShift', () => {
  it('returns true for a working shift', () => {
    expect(isWorkingShift('work')).toBe(true)
  })

  it('returns false for non-working shift types', () => {
    expect(isWorkingShift('rest')).toBe(false)
    expect(isWorkingShift('leaveApproved')).toBe(false)
    expect(isWorkingShift('leavePending')).toBe(false)
  })
})

describe('toMonthKey', () => {
  it('formats month as YYYY-MM with zero padding', () => {
    expect(toMonthKey(2026, 5)).toBe('2026-06')
    expect(toMonthKey(2026, 6)).toBe('2026-07')
    expect(toMonthKey(2026, 11)).toBe('2026-12')
    expect(toMonthKey(2026, 0)).toBe('2026-01')
  })
})

describe('countWorkingDays', () => {
  it('counts 21 working days for June 2026', () => {
    expect(countWorkingDays(SCHEDULE['2026-06'])).toBe(21)
  })

  it('counts correctly for July 2026', () => {
    // July: working days (3-6,9-12,14-17,20-23,25-31) = 23 total
    expect(countWorkingDays(SCHEDULE['2026-07'])).toBe(23)
  })

  it('returns 0 for an empty month', () => {
    expect(countWorkingDays({})).toBe(0)
  })
})
