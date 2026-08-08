import { describe, it, expect } from 'vitest'

// ---------------------------------------------------------------------------
// Inline mirrors of pure helper functions from the Employee Database feature
// (frontend/src/EmployeeDatabase/*). Same "mirrored copy" convention as
// Bhargavi Venkatesh's paramedic-portal.test.js and my own
// leave-type-management.test.js / staff-leave-affected-shifts.test.js —
// these are pure functions with no React/DOM dependency, so they're tested
// directly rather than through a full component render.
// ---------------------------------------------------------------------------

// From EmployeeTable.jsx
const IDENTITY_COLORS = ['#6366f1', '#0d9488', '#ea580c', '#8b5cf6', '#2563eb', '#dc2626']
function identityColorFor(name) {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0
  return IDENTITY_COLORS[hash % IDENTITY_COLORS.length]
}
function initialsFor(name) {
  const letters = String(name).split(/\s+/).filter(Boolean).map((w) => w[0]).join('').toUpperCase()
  return letters.slice(0, 2) || 'ST'
}

// From EmployeeTable.jsx
const PATTERN_DAY_KEYS = [
  { key: 'mon', label: 'Mon' }, { key: 'tue', label: 'Tue' }, { key: 'wed', label: 'Wed' },
  { key: 'thu', label: 'Thu' }, { key: 'fri', label: 'Fri' }, { key: 'sat', label: 'Sat' }, { key: 'sun', label: 'Sun' },
]
function summarizePattern(pattern) {
  if (!pattern) return 'No pattern set'
  const working = PATTERN_DAY_KEYS.filter((d) => pattern[d.key]).map((d) => d.label)
  return working.length ? working.join(', ') : 'All days OFF'
}

// From EmployeeTable.jsx's pagination math
function paginationState(totalItems, page, pageSize) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const safePage = Math.min(page, totalPages - 1)
  const rangeStart = totalItems === 0 ? 0 : safePage * pageSize + 1
  const rangeEnd = Math.min(totalItems, rangeStart + pageSize - 1)
  return { totalPages, safePage, rangeStart, rangeEnd }
}

// From EmployeeFilters.jsx
function statusCounts(staffList) {
  return {
    all: staffList.length,
    onboarding: staffList.filter((s) => s.status === 'onboarding').length,
    active: staffList.filter((s) => s.status === 'active').length,
    offboarding: staffList.filter((s) => s.status === 'offboarding').length,
    terminated: staffList.filter((s) => s.status === 'terminated').length,
  }
}

// From EmployeeDatabase.jsx's filteredStaff useMemo — the combined search +
// status-filter predicate applied to the staff directory.
function matchesEmployeeFilter(s, search, statusFilter) {
  const term = search.trim().toLowerCase()
  if (term) {
    const haystack = [s.id, s.name, s.phone, s.role].join(' ').toLowerCase()
    if (!haystack.includes(term)) return false
  }
  if (statusFilter !== 'all' && s.status !== statusFilter) return false
  return true
}

// From EmployeeKpis.jsx — the 4 KPI counts, all computed excluding archived
// (deletedAt set) records. "Total Workforce" mirrors the backend's own
// ACTIVE_STAFF_FILTER concept (everyone except terminated), not a raw count
// of every non-archived document.
function computeKpiCounts(staffList) {
  const live = staffList.filter((s) => !s.deletedAt)
  return {
    total: live.filter((s) => s.status !== 'terminated').length,
    active: live.filter((s) => s.status === 'active').length,
    onboarding: live.filter((s) => s.status === 'onboarding').length,
    offboarding: live.filter((s) => s.status === 'offboarding').length,
  }
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('identityColorFor — deterministic per-name colour for table avatars', () => {
  it('returns the same colour for the same name every time', () => {
    expect(identityColorFor('Kumar Raj')).toBe(identityColorFor('Kumar Raj'))
  })

  it('only ever returns a colour from the fixed palette', () => {
    expect(IDENTITY_COLORS).toContain(identityColorFor('John Tan'))
    expect(IDENTITY_COLORS).toContain(identityColorFor('Sarah Lim'))
  })

  it('gives different names different colours (no forced collision for these two)', () => {
    expect(identityColorFor('John Tan')).not.toBe(identityColorFor('Sarah Lim'))
  })
})

describe('initialsFor — table avatar initials', () => {
  it('takes the first letter of each word, uppercased', () => {
    expect(initialsFor('John Tan')).toBe('JT')
    expect(initialsFor('sarah lim')).toBe('SL')
  })

  it('caps at 2 letters for a 3+ word name', () => {
    expect(initialsFor('Siti Nur Rahimah')).toBe('SN')
  })

  it('handles a single-word name', () => {
    expect(initialsFor('Shafiya')).toBe('S')
  })

  it('falls back to "ST" for an empty or whitespace-only name', () => {
    expect(initialsFor('')).toBe('ST')
    expect(initialsFor('   ')).toBe('ST')
  })
})

describe('summarizePattern — Staff Directory Schedule column', () => {
  it('returns "No pattern set" for a null/undefined pattern', () => {
    expect(summarizePattern(null)).toBe('No pattern set')
    expect(summarizePattern(undefined)).toBe('No pattern set')
  })

  it('lists the working days, abbreviated, in week order', () => {
    const pattern = { mon: { start: '08:00', end: '20:00' }, wed: { start: '08:00', end: '20:00' }, fri: { start: '08:00', end: '20:00' } }
    expect(summarizePattern(pattern)).toBe('Mon, Wed, Fri')
  })

  it('returns "All days OFF" when every day is null', () => {
    const pattern = { mon: null, tue: null, wed: null, thu: null, fri: null, sat: null, sun: null }
    expect(summarizePattern(pattern)).toBe('All days OFF')
  })
})

describe('paginationState — Staff Directory pagination math', () => {
  it('computes a single page when everything fits', () => {
    const { totalPages, rangeStart, rangeEnd } = paginationState(5, 0, 10)
    expect(totalPages).toBe(1)
    expect(rangeStart).toBe(1)
    expect(rangeEnd).toBe(5)
  })

  it('computes the correct range for page 2 of a 27-record, 5-per-page list', () => {
    const { totalPages, rangeStart, rangeEnd } = paginationState(27, 1, 5)
    expect(totalPages).toBe(6)
    expect(rangeStart).toBe(6)
    expect(rangeEnd).toBe(10)
  })

  it('clamps to the last valid page when the requested page no longer exists', () => {
    // e.g. the Director was on page 6 (27 records / 5 per page) and an
    // archive action shrank the filtered list down to 12 records.
    const { safePage, totalPages } = paginationState(12, 5, 5)
    expect(totalPages).toBe(3)
    expect(safePage).toBe(2)
  })

  it('returns a range of 0-0 for an empty list', () => {
    const { rangeStart, rangeEnd, totalPages } = paginationState(0, 0, 10)
    expect(rangeStart).toBe(0)
    expect(rangeEnd).toBe(0)
    expect(totalPages).toBe(1)
  })
})

describe('statusCounts — status filter chip counts', () => {
  const staffList = [
    { status: 'onboarding' }, { status: 'active' }, { status: 'active' },
    { status: 'offboarding' }, { status: 'terminated' },
  ]

  it('counts every record for "all"', () => {
    expect(statusCounts(staffList).all).toBe(5)
  })

  it('counts each status independently', () => {
    const counts = statusCounts(staffList)
    expect(counts.onboarding).toBe(1)
    expect(counts.active).toBe(2)
    expect(counts.offboarding).toBe(1)
    expect(counts.terminated).toBe(1)
  })

  it('returns all-zero counts for an empty list', () => {
    expect(statusCounts([])).toEqual({ all: 0, onboarding: 0, active: 0, offboarding: 0, terminated: 0 })
  })
})

describe('matchesEmployeeFilter — search box + status filter chips combined', () => {
  const kumar = { id: 'S-001', name: 'Kumar Raj', phone: '6591234501', role: 'Paramedic', status: 'active' }
  const john = { id: 'S-002', name: 'John Tan', phone: '6588094195', role: 'Driver', status: 'onboarding' }

  it('matches by name, case-insensitively', () => {
    expect(matchesEmployeeFilter(kumar, 'kumar', 'all')).toBe(true)
    expect(matchesEmployeeFilter(kumar, 'KUMAR', 'all')).toBe(true)
    expect(matchesEmployeeFilter(kumar, 'john', 'all')).toBe(false)
  })

  it('also matches by phone number and role', () => {
    expect(matchesEmployeeFilter(kumar, '6591234501', 'all')).toBe(true)
    expect(matchesEmployeeFilter(john, 'driver', 'all')).toBe(true)
  })

  it('also matches by record id', () => {
    expect(matchesEmployeeFilter(kumar, 's-001', 'all')).toBe(true)
  })

  it('the status filter only matches that exact status', () => {
    expect(matchesEmployeeFilter(john, '', 'onboarding')).toBe(true)
    expect(matchesEmployeeFilter(kumar, '', 'onboarding')).toBe(false)
  })

  it('combines search and status filter with AND semantics', () => {
    // Kumar is active, but a search for "john" must still exclude him even under the "all" filter.
    expect(matchesEmployeeFilter(kumar, 'john', 'active')).toBe(false)
  })
})

describe('computeKpiCounts — KPI row (Total Workforce / Active / Onboarding / Offboarding)', () => {
  it('excludes archived (deletedAt set) records from every count', () => {
    const staffList = [
      { status: 'active', deletedAt: null },
      { status: 'active', deletedAt: new Date().toISOString() },
    ]
    expect(computeKpiCounts(staffList).active).toBe(1)
    expect(computeKpiCounts(staffList).total).toBe(1)
  })

  it('"Total Workforce" excludes terminated staff, mirroring the backend\'s ACTIVE_STAFF_FILTER', () => {
    const staffList = [
      { status: 'active', deletedAt: null },
      { status: 'onboarding', deletedAt: null },
      { status: 'offboarding', deletedAt: null },
      { status: 'terminated', deletedAt: null },
    ]
    expect(computeKpiCounts(staffList).total).toBe(3)
  })

  it('counts each lifecycle status independently', () => {
    const staffList = [
      { status: 'onboarding', deletedAt: null },
      { status: 'offboarding', deletedAt: null },
      { status: 'offboarding', deletedAt: null },
    ]
    const counts = computeKpiCounts(staffList)
    expect(counts.onboarding).toBe(1)
    expect(counts.offboarding).toBe(2)
    expect(counts.active).toBe(0)
  })

  it('returns all-zero counts for an empty staff list', () => {
    expect(computeKpiCounts([])).toEqual({ total: 0, active: 0, onboarding: 0, offboarding: 0 })
  })
})
