import { describe, it, expect } from 'vitest'

// ---------------------------------------------------------------------------
// Auto-Rota / Monthly Schedule — frontend pure-logic unit tests.
//
// Same convention as the teammate's paramedic-portal.test.js: the pure helper
// functions live inside the monolithic src/App.jsx, so they're mirrored here
// (identical logic) and tested directly. If App.jsx is later split into
// modules, these can import the real functions instead.
// ---------------------------------------------------------------------------

// --- mirrored from App.jsx -------------------------------------------------

// Slots are stored as D1–D9 for both roles; the grid labels them per role.
function slotLabel(role, slot) {
  return (role === 'Paramedic' ? 'P' : 'D') + slot.slice(1)
}

// The 12-day rest-day strip: two weeks bracketing a worked weekend, each day
// carrying its offset from the worked Saturday. Sat(0)/Sun(1) are worked.
const REST_STRIP = [
  { off: -5, letter: 'M' }, { off: -4, letter: 'T' }, { off: -3, letter: 'W' }, { off: -2, letter: 'T' }, { off: -1, letter: 'F' },
  { off: 0, letter: 'S', work: true }, { off: 1, letter: 'S', work: true },
  { off: 2, letter: 'M' }, { off: 3, letter: 'T' }, { off: 4, letter: 'W' }, { off: 5, letter: 'T' }, { off: 6, letter: 'F' },
]
const WEEKDAY = { 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday', 4: 'Thursday', 5: 'Friday' }
function offsetLabelClient(off) {
  const wd = off < 0 ? 6 + off : off - 1
  return `${WEEKDAY[wd]} (${off < 0 ? 'before' : 'after'} weekend)`
}
function toggleOffset(offsets, off) {
  return (offsets.includes(off) ? offsets.filter((o) => o !== off) : [...offsets, off]).sort((a, b) => a - b)
}

// Coverage health for a calendar day (drives the green/amber/red dots).
function dayHealth(crews, onLeave) {
  if (crews.length === 0) return null
  if (onLeave.some((p) => !p.covered)) return 'risk'
  if (crews.some((c) => !c.standby && (!c.Driver || !c.Paramedic))) return 'partial'
  return 'full'
}

// Draft-vs-published diff (what changed since staff last saw the schedule).
function diffRota(r) {
  const snap = r?.publishedSnapshot
  if (!r || !snap) return null
  const cellChanges = [], slotChanges = []
  const snapByDate = {}
  ;(snap.roster || []).forEach((row) => { snapByDate[row.date] = row })
  for (const row of (r.roster || [])) {
    const old = snapByDate[row.date]
    if (!old) continue
    for (let n = 1; n <= 9; n++) {
      const k = 'D' + n
      if ((row[k] || '') !== (old[k] || '')) cellChanges.push({ date: row.date, slot: k, from: old[k] || '', to: row[k] || '' })
    }
  }
  for (let n = 1; n <= 9; n++) {
    const k = 'D' + n
    const a = snap.slotMap?.[k]?.name || '', b = r.slotMap?.[k]?.name || ''
    if (a !== b) slotChanges.push({ slot: k, from: a || '(unassigned)', to: b || '(unassigned)' })
  }
  return { cellChanges, slotChanges }
}

// --- tests -----------------------------------------------------------------

describe('slotLabel', () => {
  it('labels driver slots D1–D9', () => {
    expect(slotLabel('Driver', 'D1')).toBe('D1')
    expect(slotLabel('Driver', 'D9')).toBe('D9')
  })
  it('labels paramedic slots P1–P9 (same underlying D-key)', () => {
    expect(slotLabel('Paramedic', 'D1')).toBe('P1')
    expect(slotLabel('Paramedic', 'D3')).toBe('P3')
  })
})

describe('REST_STRIP', () => {
  it('spans 12 days with the worked weekend in the middle', () => {
    expect(REST_STRIP).toHaveLength(12)
    const work = REST_STRIP.filter((d) => d.work).map((d) => d.off)
    expect(work).toEqual([0, 1]) // only Sat + Sun are worked
  })
  it('offsets run -5..+6 in order', () => {
    expect(REST_STRIP.map((d) => d.off)).toEqual([-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6])
  })
})

describe('offsetLabelClient', () => {
  it('names before-weekend days', () => {
    expect(offsetLabelClient(-1)).toBe('Friday (before weekend)')
    expect(offsetLabelClient(-5)).toBe('Monday (before weekend)')
  })
  it('names after-weekend days', () => {
    expect(offsetLabelClient(2)).toBe('Monday (after weekend)')
    expect(offsetLabelClient(6)).toBe('Friday (after weekend)')
  })
})

describe('toggleOffset', () => {
  it('adds an offset and keeps the list sorted', () => {
    expect(toggleOffset([-1, 2], 3)).toEqual([-1, 2, 3])
    expect(toggleOffset([2], -1)).toEqual([-1, 2])
  })
  it('removes an offset that is already selected', () => {
    expect(toggleOffset([-1, 2], 2)).toEqual([-1])
  })
})

describe('dayHealth', () => {
  it('returns null when nothing is rostered', () => {
    expect(dayHealth([], [])).toBeNull()
  })
  it('returns full when every non-standby ambulance has both roles', () => {
    const crews = [
      { amb: 'AMB-01', Driver: 'A', Paramedic: 'B' },
      { amb: 'AMB-09', Driver: 'C', Paramedic: 'D', standby: true },
    ]
    expect(dayHealth(crews, [])).toBe('full')
  })
  it('returns partial when a crew is short a role', () => {
    const crews = [{ amb: 'AMB-01', Driver: 'A' }] // no Paramedic
    expect(dayHealth(crews, [])).toBe('partial')
  })
  it('returns risk when someone is on leave with no cover', () => {
    const crews = [{ amb: 'AMB-01', Driver: 'A', Paramedic: 'B' }]
    expect(dayHealth(crews, [{ name: 'X', role: 'Driver', covered: false }])).toBe('risk')
  })
  it('ignores a standby-only gap', () => {
    const crews = [{ amb: 'AMB-09', Driver: 'A', standby: true }]
    expect(dayHealth(crews, [])).toBe('full')
  })
})

describe('diffRota', () => {
  it('returns null when there is no published snapshot', () => {
    expect(diffRota({ roster: [], slotMap: {} })).toBeNull()
  })
  it('detects a changed cell', () => {
    const r = {
      roster: [{ date: '2026-07-01', D1: 'L' }],
      slotMap: {},
      publishedSnapshot: { roster: [{ date: '2026-07-01', D1: 'W' }], slotMap: {} },
    }
    const d = diffRota(r)
    expect(d.cellChanges).toEqual([{ date: '2026-07-01', slot: 'D1', from: 'W', to: 'L' }])
    expect(d.slotChanges).toHaveLength(0)
  })
  it('detects a slot reassignment', () => {
    const r = {
      roster: [],
      slotMap: { D1: { name: 'New Driver' } },
      publishedSnapshot: { roster: [], slotMap: { D1: { name: 'Old Driver' } } },
    }
    const d = diffRota(r)
    expect(d.slotChanges).toEqual([{ slot: 'D1', from: 'Old Driver', to: 'New Driver' }])
  })
  it('reports no changes when the draft equals the snapshot', () => {
    const roster = [{ date: '2026-07-01', D1: 'W' }]
    const slotMap = { D1: { name: 'Same' } }
    const d = diffRota({ roster, slotMap, publishedSnapshot: { roster, slotMap } })
    expect(d.cellChanges).toHaveLength(0)
    expect(d.slotChanges).toHaveLength(0)
  })
})
