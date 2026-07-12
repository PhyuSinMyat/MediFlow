import { describe, it, expect } from 'vitest'

// ---------------------------------------------------------------------------
// Inline mirrors of pure helper functions from the Leave Type Management
// feature (frontend/src/LeaveTypeManagement/*). Same "mirrored copy"
// convention as Bhargavi Venkatesh's paramedic-portal.test.js — these are
// pure functions with no React/DOM dependency, so they're tested directly
// rather than through a full component render.
// ---------------------------------------------------------------------------

// From LeaveTypeTable.jsx
const IDENTITY_COLORS = ['#6366f1', '#0d9488', '#ea580c', '#8b5cf6', '#2563eb', '#dc2626']
function identityColorFor(name) {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0
  return IDENTITY_COLORS[hash % IDENTITY_COLORS.length]
}
function initialsFor(name) {
  const letters = String(name).split(/\s+/).filter(Boolean).map((w) => w[0]).join('').toUpperCase()
  return letters.slice(0, 2) || 'LT'
}

// From LeaveTypeActivityMenu.jsx
function activityLabel(t) {
  if (t.enabledStatus === 'Disabled') return 'disabled'
  if (t.releaseStatus === 'Released') return 'released'
  return 'updated'
}
function relativeTime(iso) {
  if (!iso) return ''
  const diffSec = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000))
  if (diffSec < 60) return 'just now'
  const diffMin = Math.round(diffSec / 60)
  if (diffMin < 60) return `${diffMin} min${diffMin === 1 ? '' : 's'} ago`
  const diffHr = Math.round(diffMin / 60)
  if (diffHr < 24) return `${diffHr} hr${diffHr === 1 ? '' : 's'} ago`
  const diffDay = Math.round(diffHr / 24)
  return `${diffDay} day${diffDay === 1 ? '' : 's'} ago`
}

// From LeaveTypePolicyPage.jsx — the Director-facing warning shown before
// saving a Draft or Disabled leave type.
function accessWarning(releaseStatus, enabledStatus) {
  if (releaseStatus === 'Draft') return 'This leave type will be saved but hidden from staff until released.'
  if (enabledStatus === 'Disabled') return 'This leave type is visible but unavailable for new requests while disabled.'
  return null
}

// From LeaveTypeManagement.jsx's filteredTypes useMemo — the combined
// search + status-filter predicate applied to the leave-type catalog.
function matchesFilter(t, search, filter) {
  const term = search.trim().toLowerCase()
  if (term && !t.name.toLowerCase().includes(term) && !(t.description || '').toLowerCase().includes(term)) return false
  if (filter === 'released' && t.releaseStatus !== 'Released') return false
  if (filter === 'draft' && t.releaseStatus !== 'Draft') return false
  if (filter === 'disabled' && t.enabledStatus !== 'Disabled') return false
  return true
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('identityColorFor — deterministic per-name colour for table avatars', () => {
  it('returns the same colour for the same name every time', () => {
    expect(identityColorFor('Annual Leave')).toBe(identityColorFor('Annual Leave'))
  })

  it('only ever returns a colour from the fixed palette', () => {
    expect(IDENTITY_COLORS).toContain(identityColorFor('Medical Leave'))
    expect(IDENTITY_COLORS).toContain(identityColorFor('Unpaid Leave'))
  })

  it('gives different names different colours (no forced collision for these two)', () => {
    expect(identityColorFor('Annual Leave')).not.toBe(identityColorFor('Medical Leave'))
  })
})

describe('initialsFor — table avatar initials', () => {
  it('takes the first letter of each word, uppercased', () => {
    expect(initialsFor('Annual Leave')).toBe('AL')
    expect(initialsFor('medical leave')).toBe('ML')
  })

  it('caps at 2 letters for a 3+ word name', () => {
    expect(initialsFor('Compassionate Family Leave')).toBe('CF')
  })

  it('handles a single-word name', () => {
    expect(initialsFor('Sabbatical')).toBe('S')
  })

  it('falls back to "LT" for an empty or whitespace-only name', () => {
    expect(initialsFor('')).toBe('LT')
    expect(initialsFor('   ')).toBe('LT')
  })
})

describe('activityLabel — Recent Activity feed label per leave type', () => {
  it('labels a Disabled type as "disabled", regardless of release status', () => {
    expect(activityLabel({ releaseStatus: 'Released', enabledStatus: 'Disabled' })).toBe('disabled')
    expect(activityLabel({ releaseStatus: 'Draft', enabledStatus: 'Disabled' })).toBe('disabled')
  })

  it('labels a Released+Enabled type as "released"', () => {
    expect(activityLabel({ releaseStatus: 'Released', enabledStatus: 'Enabled' })).toBe('released')
  })

  it('labels a Draft+Enabled type as "updated" (the fallback case)', () => {
    expect(activityLabel({ releaseStatus: 'Draft', enabledStatus: 'Enabled' })).toBe('updated')
  })
})

describe('relativeTime — Recent Activity feed timestamps', () => {
  it('returns "just now" for a few seconds ago', () => {
    expect(relativeTime(new Date(Date.now() - 5_000).toISOString())).toBe('just now')
  })

  it('uses singular "min" for exactly one minute ago', () => {
    expect(relativeTime(new Date(Date.now() - 60_000).toISOString())).toBe('1 min ago')
  })

  it('uses plural "mins" for multi-minute gaps', () => {
    expect(relativeTime(new Date(Date.now() - 10 * 60_000).toISOString())).toBe('10 mins ago')
  })

  it('switches to hours once past 60 minutes', () => {
    expect(relativeTime(new Date(Date.now() - 3 * 60 * 60_000).toISOString())).toBe('3 hrs ago')
  })

  it('switches to days once past 24 hours', () => {
    expect(relativeTime(new Date(Date.now() - 2 * 24 * 60 * 60_000).toISOString())).toBe('2 days ago')
  })

  it('returns an empty string for a missing timestamp', () => {
    expect(relativeTime(null)).toBe('')
    expect(relativeTime(undefined)).toBe('')
  })
})

describe('accessWarning — Director-facing warning before saving a hidden leave type', () => {
  it('warns that a Draft type stays hidden, regardless of its availability toggle', () => {
    expect(accessWarning('Draft', 'Enabled')).toMatch(/hidden from staff until released/)
    expect(accessWarning('Draft', 'Disabled')).toMatch(/hidden from staff until released/)
  })

  it('warns that a Released+Disabled type is unavailable for new requests', () => {
    expect(accessWarning('Released', 'Disabled')).toMatch(/unavailable for new requests/)
  })

  it('returns no warning for a fully live Released+Enabled type', () => {
    expect(accessWarning('Released', 'Enabled')).toBeNull()
  })
})

describe('matchesFilter — search box + status filter chips combined', () => {
  const medicalLeave = { name: 'Medical Leave', description: 'MC required', releaseStatus: 'Released', enabledStatus: 'Enabled' }
  const trainingLeave = { name: 'Training Leave', description: 'External courses', releaseStatus: 'Draft', enabledStatus: 'Enabled' }
  const compassionateLeave = { name: 'Compassionate Leave', description: '', releaseStatus: 'Released', enabledStatus: 'Disabled' }

  it('matches by name, case-insensitively', () => {
    expect(matchesFilter(medicalLeave, 'medical', 'all')).toBe(true)
    expect(matchesFilter(medicalLeave, 'MEDICAL', 'all')).toBe(true)
    expect(matchesFilter(medicalLeave, 'training', 'all')).toBe(false)
  })

  it('also matches against the description text', () => {
    expect(matchesFilter(medicalLeave, 'MC required', 'all')).toBe(true)
  })

  it('the "released" filter excludes Draft types', () => {
    expect(matchesFilter(medicalLeave, '', 'released')).toBe(true)
    expect(matchesFilter(trainingLeave, '', 'released')).toBe(false)
  })

  it('the "draft" filter only matches Draft types', () => {
    expect(matchesFilter(trainingLeave, '', 'draft')).toBe(true)
    expect(matchesFilter(medicalLeave, '', 'draft')).toBe(false)
  })

  it('the "disabled" filter reads enabledStatus, independent of releaseStatus', () => {
    expect(matchesFilter(compassionateLeave, '', 'disabled')).toBe(true)
    expect(matchesFilter(medicalLeave, '', 'disabled')).toBe(false)
  })

  it('combines search and filter with AND semantics', () => {
    // Compassionate Leave is Disabled, but a search for "medical" must still exclude it.
    expect(matchesFilter(compassionateLeave, 'medical', 'disabled')).toBe(false)
  })
})
