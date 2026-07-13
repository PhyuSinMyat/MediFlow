import { describe, it, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

// ---------------------------------------------------------------------------
// Live admin-configurable LeaveType catalog as the single source of truth
// for leave entitlement — leaveBalanceService.js (getActiveLeaveTypes,
// computeLeaveBalance, checkLeaveTypeLimit) and the WhatsApp bot's dynamic
// leaveType step (botService.js STEPS, resolveLeaveType, leaveTypePrompt).
//
// Before tonight's fix, entitlement was enforced from a hardcoded
// LEAVE_POLICY object (e.g. Medical Leave = 60 days) that could silently
// drift from whatever an admin actually configured in the Leave Type
// Management screen (LeaveType.maxDays) — and the bot's leaveType question
// was a separate hardcoded whitelist that never read that catalog at all,
// so a type added/renamed/disabled by an admin had no effect on WhatsApp
// submissions. These tests exercise the real services against a real
// Mongoose connection, but NEVER against the app's actual database:
// MONGODB_URI/MONGO_URI are cleared below before connectDB() runs, so
// connectDB() (src/db.js) falls back to its own ephemeral in-memory MongoDB
// (mongodb-memory-server) instead — same convention as
// "Bhargavi Venkatesh/leave-impact.test.js".
// ---------------------------------------------------------------------------

delete process.env.MONGODB_URI
delete process.env.MONGO_URI

const { connectDB, disconnectDB } = await import('../../src/db.js')
const { default: LeaveType } = await import('../../src/models/LeaveType.js')
const { default: LeaveRequest } = await import('../../src/models/LeaveRequest.js')
const { getActiveLeaveTypes, computeLeaveBalance, checkLeaveTypeLimit } = await import('../../src/services/leaveBalanceService.js')
const { STEPS } = await import('../../src/services/botService.js')

const PHONE = '65001234'

function leaveType(overrides = {}) {
  return {
    id: `LT-${Math.random().toString(36).slice(2, 8)}`,
    name: 'Annual Leave',
    description: '',
    maxDays: 14,
    requiresDocument: false,
    releaseStatus: 'Released',
    enabledStatus: 'Enabled',
    deletedAt: null,
    ...overrides,
  }
}

function approvedRequest(overrides = {}) {
  return {
    id: `LR-${Math.random().toString(36).slice(2, 8)}`,
    phone: PHONE, fullName: 'Test Staff', role: 'Driver',
    leaveDates: '10 Jan 2027', ambulance: 'AMB-01', leaveType: 'Annual Leave',
    mcDocument: 'N/A', mcVerification: { status: 'not-applicable', reason: null },
    status: 'approved', submittedAt: new Date('2027-01-01'), approvedAt: new Date('2027-01-01'),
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
  await LeaveType.deleteMany({})
  await LeaveRequest.deleteMany({})
})

describe('getActiveLeaveTypes — live "visible/usable to staff" filter', () => {
  it('excludes Draft, Disabled, and soft-deleted types, keeping only Released+Enabled', async () => {
    await LeaveType.create(leaveType({ name: 'Annual Leave' }))
    await LeaveType.create(leaveType({ name: 'Training Leave', releaseStatus: 'Draft' }))
    await LeaveType.create(leaveType({ name: 'Compassionate Leave', enabledStatus: 'Disabled' }))
    await LeaveType.create(leaveType({ name: 'Sabbatical', deletedAt: new Date() }))

    const active = await getActiveLeaveTypes()
    assert.deepEqual(active.map((t) => t.name).sort(), ['Annual Leave'])
  })
})

describe('computeLeaveBalance — entitlement sourced from the live LeaveType.maxDays', () => {
  it('reflects the real admin-configured maxDays, not a hardcoded policy number', async () => {
    // Regression guard: the old hardcoded LEAVE_POLICY gave Medical Leave a
    // 60-day allowance regardless of what an admin actually set.
    await LeaveType.create(leaveType({ name: 'Medical Leave', maxDays: 13 }))
    const [balance] = await computeLeaveBalance({ phone: PHONE, year: 2027 })
    assert.equal(balance.leaveType, 'Medical Leave')
    assert.equal(balance.entitlementDays, 13)
    assert.notEqual(balance.entitlementDays, 60)
  })

  it('sums usedDays only from approved requests that fall within the queried year', async () => {
    await LeaveType.create(leaveType({ name: 'Annual Leave', maxDays: 14 }))
    await LeaveRequest.create(approvedRequest({ leaveDates: '10-12 Jan 2027' })) // 3 days in 2027
    await LeaveRequest.create(approvedRequest({ leaveDates: '28-29 Dec 2026' })) // 2 days, wrong year

    const [balance] = await computeLeaveBalance({ phone: PHONE, year: 2027 })
    assert.equal(balance.usedDays, 3)
    assert.equal(balance.remainingDays, 11)
  })

  it('never counts a still-pending request as used', async () => {
    await LeaveType.create(leaveType({ name: 'Annual Leave', maxDays: 14 }))
    await LeaveRequest.create(approvedRequest({ status: 'pending', approvedAt: null, leaveDates: '5 Jan 2027' }))

    const [balance] = await computeLeaveBalance({ phone: PHONE, year: 2027 })
    assert.equal(balance.usedDays, 0)
    assert.equal(balance.remainingDays, 14)
  })

  it('returns remainingDays: null for an uncapped type (maxDays: null), even with real usage', async () => {
    await LeaveType.create(leaveType({ name: 'Unpaid Leave', maxDays: null }))
    await LeaveRequest.create(approvedRequest({ leaveType: 'Unpaid Leave', leaveDates: '3 Feb 2027' }))

    const [balance] = await computeLeaveBalance({ phone: PHONE, year: 2027 })
    assert.equal(balance.entitlementDays, null)
    assert.equal(balance.usedDays, 1)
    assert.equal(balance.remainingDays, null)
  })

  it('still includes a leave type the staff member has never taken, with usedDays: 0', async () => {
    await LeaveType.create(leaveType({ name: 'Emergency Leave', maxDays: 2 }))
    const [balance] = await computeLeaveBalance({ phone: PHONE, year: 2027 })
    assert.equal(balance.usedDays, 0)
    assert.equal(balance.remainingDays, 2)
  })
})

describe('checkLeaveTypeLimit — day-limit enforcement matches the live cap', () => {
  it('rejects a request that would exceed the real admin-configured cap', async () => {
    await LeaveType.create(leaveType({ name: 'Medical Leave', maxDays: 13 }))
    const result = await checkLeaveTypeLimit({ phone: PHONE, leaveType: 'Medical Leave', parsedDates: Array.from({ length: 14 }, (_, i) => `2027-02-${String(i + 1).padStart(2, '0')}`) })
    assert.equal(result.allowed, false)
    assert.match(result.error, /13-day 2027 entitlement/)
  })

  it('allows a request that exactly matches the remaining capacity (boundary)', async () => {
    await LeaveType.create(leaveType({ name: 'Emergency Leave', maxDays: 2 }))
    const result = await checkLeaveTypeLimit({ phone: PHONE, leaveType: 'Emergency Leave', parsedDates: ['2027-03-01', '2027-03-02'] })
    assert.equal(result.allowed, true)
  })

  it('warns (but still allows) when the remaining balance would drop to the low-balance threshold', async () => {
    await LeaveType.create(leaveType({ name: 'Annual Leave', maxDays: 14 }))
    await LeaveRequest.create(approvedRequest({ leaveDates: '1-10 Jan 2027' })) // 10 days used, 4 left
    const result = await checkLeaveTypeLimit({ phone: PHONE, leaveType: 'Annual Leave', parsedDates: ['2027-02-01'] }) // uses 1, leaves 3
    assert.equal(result.allowed, true)
    assert.match(result.warning, /only 3 day\(s\) will be left/)
  })

  it('never limits an uncapped type (maxDays: null), regardless of how many days are requested', async () => {
    await LeaveType.create(leaveType({ name: 'Unpaid Leave', maxDays: null }))
    const manyDays = Array.from({ length: 30 }, (_, i) => `2027-04-${String((i % 28) + 1).padStart(2, '0')}`)
    const result = await checkLeaveTypeLimit({ phone: PHONE, leaveType: 'Unpaid Leave', parsedDates: manyDays })
    assert.equal(result.allowed, true)
    assert.equal(result.warning, null)
  })

  it('does not enforce a limit for a type that is not currently active (Draft/Disabled/unknown)', async () => {
    await LeaveType.create(leaveType({ name: 'Training Leave', maxDays: 3, releaseStatus: 'Draft' }))
    const result = await checkLeaveTypeLimit({ phone: PHONE, leaveType: 'Training Leave', parsedDates: ['2027-05-01', '2027-05-02', '2027-05-03', '2027-05-04'] })
    assert.equal(result.allowed, true)
  })
})

describe('WhatsApp bot leaveType step — dynamic, catalog-driven (botService.js STEPS)', () => {
  const leaveTypeStep = STEPS.find((s) => s.field === 'leaveType')

  it('ask() lists every currently active leave type by name', async () => {
    await LeaveType.create(leaveType({ name: 'Annual Leave' }))
    await LeaveType.create(leaveType({ name: 'Medical Leave' }))
    const prompt = await leaveTypeStep.ask()
    assert.match(prompt, /Annual Leave/)
    assert.match(prompt, /Medical Leave/)
  })

  it('ask() adds a known alias hint only for types that have one', async () => {
    await LeaveType.create(leaveType({ name: 'Annual Leave' }))
    await LeaveType.create(leaveType({ name: 'Sabbatical' })) // no alias defined for this custom type
    const prompt = await leaveTypeStep.ask()
    assert.match(prompt, /Annual Leave\* \(or AL\)/)
    assert.doesNotMatch(prompt, /Sabbatical\* \(or/)
  })

  it('validate()/clean() resolve a known alias case-insensitively to the canonical name', async () => {
    await LeaveType.create(leaveType({ name: 'Medical Leave' }))
    assert.equal(await leaveTypeStep.validate('mc'), null)
    assert.equal(await leaveTypeStep.clean('mc'), 'Medical Leave')
    assert.equal(await leaveTypeStep.clean('MC'), 'Medical Leave')
  })

  it('validate()/clean() resolve the full type name typed in a different case', async () => {
    await LeaveType.create(leaveType({ name: 'Annual Leave' }))
    assert.equal(await leaveTypeStep.validate('annual leave'), null)
    assert.equal(await leaveTypeStep.clean('annual leave'), 'Annual Leave')
  })

  it('rejects an unknown leave type, listing the currently active choices in the error', async () => {
    await LeaveType.create(leaveType({ name: 'Annual Leave' }))
    const error = await leaveTypeStep.validate('Sabbatical')
    assert.match(error, /Annual Leave/)
  })

  it('rejects a Draft (not-yet-released) type even when typed exactly — the bot never sees it', async () => {
    await LeaveType.create(leaveType({ name: 'Training Leave', releaseStatus: 'Draft' }))
    const error = await leaveTypeStep.validate('Training Leave')
    assert.ok(error, 'a Draft type must not validate, even by its exact name')
  })
})
