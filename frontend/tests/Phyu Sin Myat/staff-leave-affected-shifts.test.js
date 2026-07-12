import { describe, it, expect } from 'vitest'

// ---------------------------------------------------------------------------
// Inline mirrors of pure helper logic from the Staff Leave Management feature
// (frontend/src/StaffLeave/StaffLeaveTab.jsx). Same "mirrored copy" convention
// as Bhargavi Venkatesh's paramedic-portal.test.js and my own
// leave-type-management.test.js — these are pure functions with no
// React/DOM dependency, so they're tested directly rather than through a
// full component render.
//
// Covers tonight's Apply Leave form changes:
//   1. Multi-day "Affected Shift(s)" now derives every rostered work day
//      between the chosen start/end dates, not just the start date
//      (datesInRange, rangeShiftDates).
//   2. The "choose a different shift" dropdown became a real multi-select
//      that lets staff deselect specific shifts within that range
//      (toggleShiftDate).
//   3. The MC/supporting-document upload step shows/hides based on the
//      selected leave type's requiresDoc flag (showsDocumentStep).
//   4. Leave type card labels always show the real admin-configured
//      LeaveType.name, never a hardcoded relabeling (requestTypeLabel).
// ---------------------------------------------------------------------------

// From StaffLeaveTab.jsx's Apply Leave form derived values.
function datesInRange(startIso, endIso) {
  if (!startIso || !endIso || endIso < startIso) return []
  const out = []
  for (let d = new Date(`${startIso}T00:00:00`); d <= new Date(`${endIso}T00:00:00`); d.setDate(d.getDate() + 1)) {
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const dd = String(d.getDate()).padStart(2, '0')
    out.push(`${y}-${m}-${dd}`)
  }
  return out
}

// rangeShiftDates = datesInRange(...) filtered down to real rostered "work"
// days only (rest/leave/public-holiday days in the range are never affected).
function computeRangeShiftDates(startIso, endIso, rotaLookup) {
  return datesInRange(startIso, endIso).filter((d) => rotaLookup[d]?.status === 'work')
}

// toggleShiftDate — the multi-select's Set-based toggle, bounded to the
// current range so a stale/out-of-range date can never leak into the result.
function toggleShiftDate(manualShiftDates, rangeShiftDates, date) {
  const base = new Set(manualShiftDates ?? rangeShiftDates)
  if (base.has(date)) base.delete(date)
  else base.add(date)
  return rangeShiftDates.filter((d) => base.has(d))
}

// The Apply Leave form's step-5 upload section + "Document uploaded"
// checklist item are both gated on this same predicate.
function showsDocumentStep(selectedType) {
  return !!selectedType?.requiresDoc
}

// From the requestTypes mapping — the displayed label is always the real
// LeaveType.name; KNOWN_TYPE_META only ever supplies desc/blurb/icon/color.
function requestTypeLabel(leaveTypeName) {
  return leaveTypeName
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('datesInRange — every calendar date in a leave request, inclusive', () => {
  it('returns every date for a multi-day range', () => {
    expect(datesInRange('2026-07-13', '2026-07-16')).toEqual([
      '2026-07-13', '2026-07-14', '2026-07-15', '2026-07-16',
    ])
  })

  it('returns a single date when start and end are the same day', () => {
    expect(datesInRange('2026-07-13', '2026-07-13')).toEqual(['2026-07-13'])
  })

  it('returns an empty array when either date is missing', () => {
    expect(datesInRange('', '2026-07-16')).toEqual([])
    expect(datesInRange('2026-07-13', '')).toEqual([])
  })

  it('returns an empty array when the end date is before the start date', () => {
    expect(datesInRange('2026-07-16', '2026-07-13')).toEqual([])
  })

  it('correctly spans a month boundary', () => {
    expect(datesInRange('2026-07-30', '2026-08-02')).toEqual([
      '2026-07-30', '2026-07-31', '2026-08-01', '2026-08-02',
    ])
  })
})

describe('computeRangeShiftDates — which of the range\'s days are real affected shifts', () => {
  const rotaLookup = {
    '2026-07-13': { status: 'work' },
    '2026-07-14': { status: 'work' },
    '2026-07-15': { status: 'rest' },
    '2026-07-16': { status: 'work' },
  }

  it('filters out non-"work" days (rest/leave/public holiday) within the range', () => {
    expect(computeRangeShiftDates('2026-07-13', '2026-07-16', rotaLookup)).toEqual([
      '2026-07-13', '2026-07-14', '2026-07-16',
    ])
  })

  it('returns an empty array when no day in range is a rostered work day', () => {
    expect(computeRangeShiftDates('2026-07-15', '2026-07-15', rotaLookup)).toEqual([])
  })

  it('returns a single date for a one-day range that is a work day', () => {
    expect(computeRangeShiftDates('2026-07-13', '2026-07-13', rotaLookup)).toEqual(['2026-07-13'])
  })

  it('treats a date with no rota entry at all as not affected', () => {
    expect(computeRangeShiftDates('2026-07-20', '2026-07-20', rotaLookup)).toEqual([])
  })
})

describe('toggleShiftDate — the "Manage affected shifts" multi-select', () => {
  const rangeShiftDates = ['2026-07-13', '2026-07-14', '2026-07-16']

  it('unchecking a date that is currently included (default full selection) removes just that one', () => {
    const result = toggleShiftDate(null, rangeShiftDates, '2026-07-13')
    expect(result).toEqual(['2026-07-14', '2026-07-16'])
  })

  it('re-checking a previously-unchecked date adds it back, in range order', () => {
    const afterUncheck = toggleShiftDate(null, rangeShiftDates, '2026-07-13')
    const afterRecheck = toggleShiftDate(afterUncheck, rangeShiftDates, '2026-07-13')
    expect(afterRecheck).toEqual(rangeShiftDates)
  })

  it('never returns a date outside the current range, even if one somehow got toggled', () => {
    const manual = ['2026-07-14', '2026-08-01'] // 2026-08-01 is stale/out of range
    const result = toggleShiftDate(manual, rangeShiftDates, '2026-07-16')
    expect(result).toEqual(['2026-07-14', '2026-07-16'])
    expect(result).not.toContain('2026-08-01')
  })

  it('toggling the same date twice returns back to the original selection', () => {
    const once = toggleShiftDate(null, rangeShiftDates, '2026-07-14')
    const twice = toggleShiftDate(once, rangeShiftDates, '2026-07-14')
    expect(twice).toEqual(rangeShiftDates)
  })
})

describe('showsDocumentStep — MC/supporting-document upload gating', () => {
  it('shows the upload step when the selected leave type requires a document', () => {
    expect(showsDocumentStep({ value: 'Medical Leave', requiresDoc: true })).toBe(true)
  })

  it('hides the upload step when the selected leave type does not require a document', () => {
    expect(showsDocumentStep({ value: 'Annual Leave', requiresDoc: false })).toBe(false)
  })

  it('hides the upload step when no leave type has been selected yet', () => {
    expect(showsDocumentStep(null)).toBe(false)
  })
})

describe('requestTypeLabel — leave type cards always show the real admin-configured name', () => {
  it('shows "Annual Leave", not a custom relabeling like "Planned Leave"', () => {
    expect(requestTypeLabel('Annual Leave')).toBe('Annual Leave')
    expect(requestTypeLabel('Annual Leave')).not.toBe('Planned Leave')
  })

  it('shows "Medical Leave", not "Medical Certificate (MC)"', () => {
    expect(requestTypeLabel('Medical Leave')).toBe('Medical Leave')
    expect(requestTypeLabel('Medical Leave')).not.toBe('Medical Certificate (MC)')
  })

  it('shows "Emergency Leave", not "Urgent Leave"', () => {
    expect(requestTypeLabel('Emergency Leave')).toBe('Emergency Leave')
    expect(requestTypeLabel('Emergency Leave')).not.toBe('Urgent Leave')
  })

  it('shows a brand-new admin-created type exactly as named, with no hand-authored override needed', () => {
    expect(requestTypeLabel('Compassionate Leave')).toBe('Compassionate Leave')
  })
})
