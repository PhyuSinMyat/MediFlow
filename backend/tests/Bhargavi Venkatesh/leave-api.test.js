import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { STEPS } from '../../src/services/botService.js'

// ---------------------------------------------------------------------------
// Leave request validation logic.
// This mirrors the validation that should be applied in the POST /api/leave
// route handler in src/index.js before writing to the database.
// ---------------------------------------------------------------------------

const VALID_LEAVE_TYPES = ['Annual Leave', 'Medical Leave', 'Emergency Leave']

function validateLeaveRequest(data) {
  if (!data.employeeId) return { valid: false, error: 'Employee ID required' }
  if (!data.startDate)  return { valid: false, error: 'Start date required' }
  if (!data.endDate)    return { valid: false, error: 'End date required' }
  if (!data.leaveType)  return { valid: false, error: 'Leave type required' }

  if (!VALID_LEAVE_TYPES.includes(data.leaveType)) {
    return { valid: false, error: 'Invalid leave type' }
  }

  const start = new Date(data.startDate)
  const end   = new Date(data.endDate)

  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    return { valid: false, error: 'Invalid date format' }
  }

  if (end < start) {
    return { valid: false, error: 'End date must be on or after start date' }
  }

  return { valid: true }
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('validateLeaveRequest — required fields', () => {
  it('rejects a request with no employeeId', () => {
    const result = validateLeaveRequest({
      startDate: '2026-07-01', endDate: '2026-07-03', leaveType: 'Annual Leave',
    })
    assert.equal(result.valid, false)
    assert.equal(result.error, 'Employee ID required')
  })

  it('rejects a request with no startDate', () => {
    const result = validateLeaveRequest({
      employeeId: 'EMP-0042', endDate: '2026-07-03', leaveType: 'Annual Leave',
    })
    assert.equal(result.valid, false)
    assert.equal(result.error, 'Start date required')
  })

  it('rejects a request with no endDate', () => {
    const result = validateLeaveRequest({
      employeeId: 'EMP-0042', startDate: '2026-07-01', leaveType: 'Annual Leave',
    })
    assert.equal(result.valid, false)
    assert.equal(result.error, 'End date required')
  })

  it('rejects a request with no leaveType', () => {
    const result = validateLeaveRequest({
      employeeId: 'EMP-0042', startDate: '2026-07-01', endDate: '2026-07-03',
    })
    assert.equal(result.valid, false)
    assert.equal(result.error, 'Leave type required')
  })
})

describe('validateLeaveRequest — leave type validation', () => {
  it('rejects an unrecognised leave type', () => {
    const result = validateLeaveRequest({
      employeeId: 'EMP-0042',
      startDate:  '2026-07-01',
      endDate:    '2026-07-03',
      leaveType:  'Sabbatical',
    })
    assert.equal(result.valid, false)
    assert.equal(result.error, 'Invalid leave type')
  })

  it('accepts "Annual Leave"', () => {
    const result = validateLeaveRequest({
      employeeId: 'EMP-0042', startDate: '2026-07-01', endDate: '2026-07-03',
      leaveType: 'Annual Leave',
    })
    assert.equal(result.valid, true)
  })

  it('accepts "Medical Leave"', () => {
    const result = validateLeaveRequest({
      employeeId: 'EMP-0042', startDate: '2026-07-14', endDate: '2026-07-14',
      leaveType: 'Medical Leave',
    })
    assert.equal(result.valid, true)
  })
})

// ---------------------------------------------------------------------------
// Bot leave-dates step — year restriction.
// Mirrors the `leaveDates` field's validate() in the STEPS array, src/index.js.
// ---------------------------------------------------------------------------

function validateLeaveDatesYear(v) {
  if (!v || v.trim().length < 5) return { valid: false, error: 'Please enter a valid date or date range.' }
  if (!/\d/.test(v))             return { valid: false, error: 'Date must include numbers.' }

  const years = v.match(/\b(20\d{2})\b/g)?.map(Number) ?? []
  if (years.length === 0)          return { valid: false, error: 'Please include the year, e.g. 10 Jul 2026.' }
  if (years.some((y) => y > 2026)) return { valid: false, error: 'future year' }
  if (years.some((y) => y < 2026)) return { valid: false, error: 'past year' }
  return { valid: true }
}

describe('bot leave-dates step — 2026-only restriction', () => {
  it('accepts a single 2026 date', () => {
    assert.equal(validateLeaveDatesYear('10 Jul 2026').valid, true)
  })

  it('accepts a 2026 date range', () => {
    assert.equal(validateLeaveDatesYear('10–12 Jul 2026').valid, true)
  })

  it('rejects a date with no year at all', () => {
    const result = validateLeaveDatesYear('10 Jul')
    assert.equal(result.valid, false)
    assert.match(result.error, /year/i)
  })

  it('rejects a future year beyond 2026', () => {
    const result = validateLeaveDatesYear('10 Jul 2027')
    assert.equal(result.valid, false)
    assert.equal(result.error, 'future year')
  })

  it('rejects a past year before 2026', () => {
    const result = validateLeaveDatesYear('5 Jan 2025')
    assert.equal(result.valid, false)
    assert.equal(result.error, 'past year')
  })

  it('rejects a range spanning into 2027', () => {
    assert.equal(validateLeaveDatesYear('30 Dec 2026 – 2 Jan 2027').valid, false)
  })
})

// ---------------------------------------------------------------------------
// Bot steps — live import from botService.js (these two fields' validate()
// don't touch the database, unlike fullName's, so they're safe to exercise
// directly without a Mongo connection).
// ---------------------------------------------------------------------------

const leaveDatesStep = STEPS.find((s) => s.field === 'leaveDates')
const ambulanceStep  = STEPS.find((s) => s.field === 'ambulance')

describe('bot leaveDates step — rejects syntactically-plausible but unparseable dates', () => {
  it('accepts a real, parseable date', () => {
    assert.equal(leaveDatesStep.validate('10 Jul 2026'), null)
  })

  it('rejects text that has a year but no actual date the parser can extract', () => {
    const error = leaveDatesStep.validate('Sometime in 2026')
    assert.match(error, /understand that date format/i)
  })
})

describe('bot ambulance step — AMB-NN format validation', () => {
  it('accepts a valid ambulance ID', () => {
    assert.equal(ambulanceStep.validate('AMB-01'), null)
  })

  it('accepts lowercase input', () => {
    assert.equal(ambulanceStep.validate('amb-07'), null)
  })

  it('rejects an ID missing the AMB- prefix', () => {
    assert.match(ambulanceStep.validate('01'), /format/i)
  })

  it('rejects an ID with the wrong number of digits', () => {
    assert.match(ambulanceStep.validate('AMB-1'), /format/i)
  })

  it('rejects free text', () => {
    assert.match(ambulanceStep.validate('Ambulance seven'), /format/i)
  })
})

describe('validateLeaveRequest — date range logic', () => {
  it('rejects end date before start date', () => {
    const result = validateLeaveRequest({
      employeeId: 'EMP-0042',
      startDate:  '2026-07-10',
      endDate:    '2026-07-05',
      leaveType:  'Annual Leave',
    })
    assert.equal(result.valid, false)
    assert.match(result.error, /end date/i)
  })

  it('accepts a same-day request (start equals end)', () => {
    const result = validateLeaveRequest({
      employeeId: 'EMP-0042',
      startDate:  '2026-07-15',
      endDate:    '2026-07-15',
      leaveType:  'Emergency Leave',
    })
    assert.equal(result.valid, true)
  })

  it('accepts a multi-day request', () => {
    const result = validateLeaveRequest({
      employeeId: 'EMP-0042',
      startDate:  '2026-08-04',
      endDate:    '2026-08-06',
      leaveType:  'Annual Leave',
    })
    assert.equal(result.valid, true)
  })
})
