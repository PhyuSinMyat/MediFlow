// services/rosterShiftFacts.js
//
// The single source of truth for "what does the Monthly Schedule actually
// say happened on this slot" — shift times, ambulance labels, whether a slot
// is covered, and how many hours someone is scheduled in a week.
//
// This exists because rotaConflictService (the Smart Conflict scan) and
// rosterValidationService (the pre-publish gate) each used to re-derive all
// of that independently, and drifted apart:
//   • the validator treated a slot with a `row.subs` cover as fine, while the
//     scan ignored `subs` entirely and logged the gap anyway — so publishing
//     could pass while the Conflict Center still showed the same day as a
//     problem, and resolving that conflict by assigning a cover reopened it
//     on the very next scan (the detector could not see the fix it had just
//     asked for);
//   • the scan counted one 10h shift PER SLOT per day (so a double-booked
//     person "worked" 20h that day) while the validator counted one per DAY,
//     so the two produced different weekly totals for the same roster.
//
// Both now import from here, so they cannot disagree again. This module is a
// LEAF — it deliberately imports nothing from the other services (rotaService
// imports and re-exports shiftForDate/ambulanceForSlot from here, so a
// circular import would otherwise be unavoidable).

// Every working day is the same fixed 10h shift — there is no shift-type
// rotation (no morning/afternoon/night split), so a worked-day count converts
// straight to hours.
export const ROSTER_SHIFT_HOURS = 10;

// Deliberately higher than scheduleService.js's MAX_WEEKLY_HOURS (44), which
// polices the sparser standalone Shift collection. This app's real rosters
// routinely run staff 40-50h/week (4-5 shifts of 10h) by design, so the 44h
// legal threshold would flag nearly every staff member every week. Set to
// flag once a 6th shift (60h) lands in the same Mon-Sun week.
export const ROSTER_MAX_WEEKLY_HOURS = 50;

// One slot per ambulance, per role. D1..D8 are the frontline crews; D9 is the
// standby seat, which has no fixed Driver/Paramedic pairing and is therefore
// exempt from the crew-completeness check.
export const FLEET_SLOTS = 9;
export const STANDBY_SLOT = "D9";
export const SLOT_KEYS = Array.from({ length: FLEET_SLOTS }, (_, i) => "D" + (i + 1));

// The one shift window every rostered day uses. Frozen so a caller can't
// mutate the shared object out from under the next one — shiftForDate hands
// the same reference to everybody rather than allocating per call.
export const ROSTER_SHIFT = Object.freeze({ start: "08:00", end: "18:00" });

// `dateStr` is deliberately unused: there is no shift-type rotation, so every
// working day resolves to the same window. It stays in the signature because
// it is the seam a future rotation (or per-holiday hours) would hang off, and
// every call site already passes the date it means. Anything that needs the
// window MUST come through here rather than re-typing the literal.
export function shiftForDate(dateStr) {
  return ROSTER_SHIFT;
}

// Slot n (D1..D9) crews ambulance AMB-0n. Driver D3 + Paramedic D3 are the
// paired crew of AMB-03 — that's how the "paired driver/paramedic" lookup
// works. Zero-padded rather than concatenated onto a literal "AMB-0" so a
// tenth ambulance would read "AMB-10", not "AMB-010".
export function ambulanceForSlot(slotNum) {
  return `AMB-${String(slotNum).padStart(2, "0")}`;
}

export function slotNumOf(slotKey) {
  return Number(String(slotKey).slice(1));
}

// Monday of the Mon-Sun week containing dateStr, as "YYYY-MM-DD".
export function mondayOf(dateStr) {
  const d = new Date(`${dateStr}T00:00:00`);
  const day = d.getDay();
  d.setDate(d.getDate() + ((day === 0 ? -6 : 1) - day));
  return isoOf(d);
}

export function isoOf(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

// "Today" from LOCAL date parts, never toISOString() — parsing a plain
// "YYYY-MM-DD" gives UTC midnight, and reading local getters off that rolls
// back a day in any negative UTC offset.
export function todayLocalStr() {
  return isoOf(new Date());
}

export function addDays(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + n);
  return isoOf(d);
}

/* ── The shared "is this slot covered?" predicate ──────────────────────────
   A one-off cover written into row.subs by a leave overlay, a conflict
   resolution (assign_candidate / assign_replacement / swap_staff), or a
   manual assignRotaShift. Returns the cover record or null.

   Every caller that asks "is this ambulance actually short a crew member?"
   MUST go through this, so the scan and the pre-publish validator always
   answer that question the same way. */
export function coverFor(row, slotKey) {
  return row?.subs?.[slotKey] || null;
}

/* ── Who really worked, deduplicated per day ───────────────────────────────
   Returns { staffId: [{ date, slot, role, ambulance, alsoSlots }] }, sorted
   by date, with AT MOST ONE ENTRY PER STAFF MEMBER PER DATE.

   The per-date dedupe matters: a person can only physically work one 10h
   shift on a given day. If they appear on two slots that day, that is a
   Double Booking — already reported as its own conflict — and counting it as
   20h would report the same single problem a second time as phantom
   overtime. The extra slots are kept on `alsoSlots` so callers can still
   describe the duplication without inflating the hour total.

   Credit follows the same rule as rotaService.calculateStaffHours: the
   slotMap holder on a "W" cell, plus (or instead) whoever is subbed in. */
export function buildWorkedDaysByStaff(docs) {
  const byStaff = {};

  for (const { role, doc } of docs) {
    if (!doc) continue;
    for (const row of doc.roster || []) {
      for (const key of SLOT_KEYS) {
        const holder = doc.slotMap?.[key];
        const sub = coverFor(row, key);
        const worked = [];
        if (row[key] === "W" && holder?.staffId) worked.push(holder);
        if (sub?.staffId) worked.push(sub);

        for (const person of worked) {
          const days = (byStaff[person.staffId] ??= new Map());
          const existing = days.get(row.date);
          if (existing) {
            // Same person, same day, another slot — record it as a duplicate
            // rather than as a second chargeable shift.
            if (existing.slot !== key && !existing.alsoSlots.includes(key)) existing.alsoSlots.push(key);
            continue;
          }
          days.set(row.date, {
            date: row.date,
            slot: key,
            role,
            ambulance: ambulanceForSlot(slotNumOf(key)),
            alsoSlots: [],
          });
        }
      }
    }
  }

  const out = {};
  for (const [staffId, days] of Object.entries(byStaff)) {
    out[staffId] = [...days.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }
  return out;
}

/* ── Weekly hour totals ────────────────────────────────────────────────────
   Returns { staffId: { weekStart: { days: [...], hours, latest } } }.
   `latest` is the last date worked in that week — callers use it to decide
   whether the week still reaches into the future and is therefore actionable. */
export function weeklyTotalsByStaff(workedDaysByStaff) {
  const out = {};
  for (const [staffId, days] of Object.entries(workedDaysByStaff)) {
    const weeks = (out[staffId] = {});
    for (const d of days) {
      const weekStart = mondayOf(d.date);
      const w = (weeks[weekStart] ??= { days: [], hours: 0, latest: "" });
      w.days.push(d);
      w.hours += ROSTER_SHIFT_HOURS;
      if (d.date > w.latest) w.latest = d.date;
    }
  }
  return out;
}

// Does the Mon-Sun week starting weekStart overlap the given calendar month?
// Used to decide which weeks a scan of (year, month) is responsible for —
// including the two weeks that straddle the month boundaries.
export function weekOverlapsMonth(weekStart, year, month) {
  const weekEnd = addDays(weekStart, 6);
  const monthStart = `${year}-${String(month).padStart(2, "0")}-01`;
  const monthEnd = isoOf(new Date(year, month, 0));
  return weekStart <= monthEnd && weekEnd >= monthStart;
}
