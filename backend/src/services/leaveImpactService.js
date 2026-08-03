// Leave Decision Support — computes, on demand, what approving a specific
// leave request has actually done (or would do) to ambulance coverage.
// Coverage is read from the REAL roster row.subs, never simulated: approving
// leave (syncApprovedLeaveIntoRoster) marks the day "L" but deliberately
// does NOT auto-pick a replacement — the Director does that manually via
// the drawer's Assign Replacement action (rotaService.assignRotaShift),
// which is the only thing that writes row.subs. So this preview only ever
// reports 100% coverage once a real assignment has actually happened; a
// freshly approved (or still-pending) request correctly shows every
// affected day as uncovered until someone is assigned. Nothing here is
// persisted — it's recomputed fresh every time the Director opens the
// decision drawer.
//
// Every output is derived from real Roster/Staff/Conflict data. Fields the
// app has no real data for (leave balance, certifications, a photo) are
// never fabricated — see leaveController.js's `impact` handler and the
// "policyNotes"/"applicability" fields below, which say plainly when a
// number can't be computed instead of guessing one.
import Staff from "../models/Staff.js";
import Roster from "../models/Roster.js";
import { parseLeaveDates } from "../../utils/rotaLeaveDates.js";
import { ambulanceForSlot, shiftForDate, findCoverForLeave, buildLeaveIndex, buildOpenConflictBlocklist } from "./rotaService.js";
import { rankCandidates } from "./recommendationService.js";
import { computeLeaveBalance } from "./leaveBalanceService.js";

// Every roster "W" day is a fixed 10h shift (see rotaService.js's
// shiftForDate) — mirrors ROSTER_SHIFT_HOURS in rotaService.js/rotaConflictService.js.
const ROSTER_SHIFT_HOURS = 10;

// Deliberately duplicated rather than imported from rotaConflictService.js
// (which itself avoids importing scheduleService.js's constant for the same
// reason — no circular import). This app's rosters routinely run staff
// 40-50h/week by design, so 50h — not the 44h Employment Act figure used for
// the sparser Shift collection — is the right comparison here too.
const ROSTER_MAX_WEEKLY_HOURS = 50;

function normPhone(p) {
  return String(p).replace(/\D/g, "");
}

// Local-time date-component arithmetic throughout (never toISOString() after
// constructing via local-time parsing) — mixing the two silently shifts the
// result by a day whenever the server's timezone isn't UTC, which would
// make the overtime week-boundary check below unreliable.
function addDays(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + n);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

function mondayOf(dateStr) {
  const d = new Date(`${dateStr}T00:00:00`);
  const day = d.getDay();
  return addDays(dateStr, (day === 0 ? -6 : 1) - day);
}

function initials(name) {
  return String(name || "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("");
}

function baseTimeline(record) {
  const steps = [
    { stage: "Submitted", at: record.submittedAt, actor: record.fullName },
    { stage: "Under Review", at: record.status === "pending" ? null : record.submittedAt, actor: "Operations Director" },
    {
      stage: record.status === "approved" ? "Approved" : record.status === "rejected" ? "Rejected" : "Pending Decision",
      at: record.approvedAt || record.rejectedAt || null,
      detail: record.reason || null,
    },
  ];
  if (record.status === "approved") {
    steps.push({
      stage: record.coverageStatus === "arranged" ? "Coverage Arranged" : "Coverage Being Arranged",
      at: record.coverageArrangedAt || null,
      actor: "Operations Director",
    });
  }
  return steps;
}

const POLICY_NOTES = { leaveBalance: "tracked", certification: "role-match-proxy" };

// Shared shape for every early-exit case where impact genuinely can't be
// computed (no staff match, non-roster role, unparseable dates, or no
// schedule generated yet) — recommendation/risk are explicitly null/"Yellow"
// with a stated reason, never a guessed Approve/Reject.
function degraded(record, extra) {
  return {
    requestId: record.id,
    status: record.status,
    coverageStatus: record.coverageStatus,
    leaveType: record.leaveType,
    leaveDates: record.leaveDates,
    ambulanceClaimed: record.ambulance,
    mcDocument: record.mcDocument,
    mcVerification: record.mcVerification,
    warnings: [],
    shiftBreakdown: [],
    coverage: null,
    replacementSuggestions: null,
    timeline: baseTimeline(record),
    policyNotes: POLICY_NOTES,
    ...extra,
  };
}

// Real per-staff, per-week hours from the Roster (both roles), using the
// same "who really worked this slot" rule as rotaService.calculateStaffHours:
// the slotMap holder on a "W" cell, or a row.subs cover instead/in addition.
// Scoped to one ISO week (which may span two calendar months) so it can be
// compared directly against ROSTER_MAX_WEEKLY_HOURS.
async function weeklyHoursForStaff(staffId, weekStart) {
  const weekEnd = addDays(weekStart, 6);

  const monthKeys = new Set([weekStart.slice(0, 7), weekEnd.slice(0, 7)]);
  let hours = 0;
  for (const key of monthKeys) {
    const [y, m] = key.split("-").map(Number);
    const [driverDoc, paramedicDoc] = await Promise.all([
      Roster.findOne({ year: y, month: m, role: "Driver" }).lean(),
      Roster.findOne({ year: y, month: m, role: "Paramedic" }).lean(),
    ]);
    for (const doc of [driverDoc, paramedicDoc]) {
      if (!doc) continue;
      for (const row of doc.roster) {
        if (row.date < weekStart || row.date > weekEnd) continue;
        for (let n = 1; n <= 9; n++) {
          const key2 = "D" + n;
          const holder = doc.slotMap?.[key2];
          const sub = row.subs?.[key2];
          if (row[key2] === "W" && holder?.staffId === staffId) hours += ROSTER_SHIFT_HOURS;
          if (sub?.staffId === staffId) hours += ROSTER_SHIFT_HOURS;
        }
      }
    }
  }
  return hours;
}

export async function computeLeaveImpact(record) {
  const staffList = await Staff.find().lean();
  const person = staffList.find((s) => normPhone(s.phone) === normPhone(record.phone));

  if (!person) {
    return degraded(record, {
      staffMatchFound: false,
      applicability: "no-staff-match",
      staff: { staffId: null, name: record.fullName, role: record.role, phone: record.phone, initials: initials(record.fullName) },
      leaveBalance: null, affectedDates: [], scheduleFound: false, slot: null, ambulance: null,
      risk: { level: "Yellow", uncoveredRatio: null },
      recommendation: {
        decision: null,
        reasons: ["No matching staff record found for this leave request — manual review required."],
        confidenceScore: null, scoreBreakdown: null,
      },
    });
  }

  const staff = { staffId: person.id, name: person.name, role: person.role, phone: person.phone, initials: initials(person.name) };

  const dates = parseLeaveDates(record.leaveDates).sort();
  // Balance year follows the leave itself when its dates parse (a request
  // spanning a year boundary is attributed to its first day), falling back
  // to submission year only when the dates couldn't be parsed at all.
  const balanceYear = dates[0] ? Number(dates[0].slice(0, 4)) : new Date(record.submittedAt).getFullYear();
  const leaveBalance = await computeLeaveBalance({ phone: person.phone, year: balanceYear });

  if (person.role !== "Driver" && person.role !== "Paramedic") {
    return degraded(record, {
      staffMatchFound: true,
      applicability: "not-roster-tracked",
      staff, leaveBalance, affectedDates: [], scheduleFound: false, slot: null, ambulance: null,
      risk: { level: "Yellow", uncoveredRatio: null },
      recommendation: {
        decision: null,
        reasons: [`${person.role} staff are not part of the ambulance roster system — operational impact cannot be computed.`],
        confidenceScore: null, scoreBreakdown: null,
      },
    });
  }

  if (!dates.length) {
    return degraded(record, {
      staffMatchFound: true,
      applicability: "unparseable-dates",
      staff, leaveBalance, affectedDates: [], scheduleFound: false, slot: null, ambulance: null,
      risk: { level: "Yellow", uncoveredRatio: null },
      recommendation: {
        decision: null,
        reasons: ["Leave dates could not be parsed — manual review required."],
        confidenceScore: null, scoreBreakdown: null,
      },
    });
  }

  const role = person.role;
  const otherRole = role === "Driver" ? "Paramedic" : "Driver";

  const byMonth = {};
  for (const date of dates) {
    const [y, m] = date.split("-");
    (byMonth[`${y}-${m}`] ??= []).push(date);
  }

  const shiftBreakdown = [];
  const coveringWeeks = {}; // staffId -> Set(weekStart) — which weeks to overtime-check them for
  let scheduleFound = false;
  let slot = null;
  let ambulance = null;

  for (const monthKey of Object.keys(byMonth)) {
    const [yStr, mStr] = monthKey.split("-");
    const year = Number(yStr), month = Number(mStr);

    const [roleRoster, otherRoster] = await Promise.all([
      Roster.findOne({ year, month, role }).lean(),
      Roster.findOne({ year, month, role: otherRole }).lean(),
    ]);
    if (!roleRoster) continue; // no schedule generated for this month yet

    const slotEntry = Object.entries(roleRoster.slotMap || {}).find(([, v]) => v.staffId === person.id);
    if (!slotEntry) continue; // staff not slotted into this month's rota
    scheduleFound = true;
    const [slotKey] = slotEntry;
    const slotNum = Number(slotKey.slice(1));
    if (!slot) { slot = slotKey; ambulance = ambulanceForSlot(slotNum); }

    // Only used to answer "is this even feasible" for the Approve/Reject
    // recommendation below (see couldBeCoveredIfAssigned) — a read-only
    // check of who's free that day, never written back and never counted
    // as coverage on its own. Real coverage always comes from row.subs.
    const [blockedStaffIdsByDate, leaveIndexByDate] = await Promise.all([
      buildOpenConflictBlocklist(year, month),
      buildLeaveIndex(year, month),
    ]);

    for (const date of byMonth[monthKey]) {
      const row = roleRoster.roster.find((r) => r.date === date);
      if (!row) continue;

      // "W" = still pending (leave hasn't been applied to the roster yet);
      // "L" = already approved (syncApprovedLeaveIntoRoster marked it).
      // Either way means the leave-taker was actually rostered to work —
      // anything else means this day was never in play.
      if (row[slotKey] !== "W" && row[slotKey] !== "L") {
        // Leave falls on a day they weren't working anyway — no impact.
        shiftBreakdown.push({
          date, day: row.day, ambulance: ambulanceForSlot(slotNum), role, otherRole,
          otherRoleWorking: null, otherRoleName: null,
          coverFound: null, coverName: null, coverStaffId: null,
          couldBeCoveredIfAssigned: null,
          resultingStatus: "not-applicable",
        });
        continue;
      }

      const otherRow = otherRoster?.roster.find((r) => r.date === date);
      const otherWorking = otherRow?.[slotKey] === "W";
      const otherPerson = otherRoster?.slotMap?.[slotKey];

      // Real assignment only — row.subs is written exclusively by a
      // Director's manual Assign Replacement action (assignRotaShift), so
      // this drives coverage/score/warnings as what actually already is,
      // never a guess about what COULD cover the day.
      const cover = row.subs?.[slotKey] || null;

      const resultingStatus = cover ? "covered" : otherWorking ? "understaffed-partial" : "understaffed-full";

      // For a real gap, separately check feasibility on an in-memory clone
      // (never persisted) — this is what tells "hasn't been assigned yet,
      // but someone's free" apart from "genuinely nobody available", which
      // the Approve/Reject recommendation and warning severity below need
      // but the coverage numbers must not be influenced by.
      const couldBeCoveredIfAssigned = cover
        ? null
        : !!findCoverForLeave(structuredClone(row), roleRoster.slotMap, slotKey, blockedStaffIdsByDate[date], leaveIndexByDate[date]);

      if (cover) {
        const weekStart = mondayOf(date);
        (coveringWeeks[cover.staffId] ??= new Set()).add(weekStart);
      }

      shiftBreakdown.push({
        date, day: row.day, ambulance: ambulanceForSlot(slotNum), role, otherRole,
        otherRoleWorking: otherWorking, otherRoleName: otherPerson?.name || null,
        coverFound: !!cover, coverName: cover?.name || null, coverStaffId: cover?.staffId || null,
        couldBeCoveredIfAssigned,
        resultingStatus,
      });
    }
  }

  shiftBreakdown.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  if (!scheduleFound) {
    return degraded(record, {
      staffMatchFound: true,
      applicability: "schedule-not-generated",
      staff, leaveBalance, affectedDates: dates, scheduleFound: false, slot: null, ambulance: null,
      risk: { level: "Yellow", uncoveredRatio: null },
      recommendation: {
        decision: null,
        reasons: ["No Monthly Schedule has been generated yet for the affected month(s) — operational impact cannot be computed until a schedule exists."],
        confidenceScore: null, scoreBreakdown: null,
      },
    });
  }

  const affectedWorking = shiftBreakdown.filter((d) => d.resultingStatus !== "not-applicable");
  const totalAffectedWorkingDays = affectedWorking.length;
  const daysFullyCrewedBefore = affectedWorking.filter((d) => d.otherRoleWorking).length;
  const daysFullyCrewedAfter = affectedWorking.filter((d) => d.coverFound && d.otherRoleWorking).length;
  const daysUnderstaffedAfter = totalAffectedWorkingDays - daysFullyCrewedAfter;

  const coveragePctBefore = totalAffectedWorkingDays ? Math.round((100 * daysFullyCrewedBefore) / totalAffectedWorkingDays) : 100;
  const coveragePctAfter = totalAffectedWorkingDays ? Math.round((100 * daysFullyCrewedAfter) / totalAffectedWorkingDays) : 100;
  // Real, from row.subs — this is "has it actually been solved", which is
  // 0% for every affected day until the Director manually assigns someone,
  // never inferred from a hypothetical match.
  const uncoveredRatio = totalAffectedWorkingDays ? daysUnderstaffedAfter / totalAffectedWorkingDays : 0;

  const understaffedDays = shiftBreakdown.filter((d) => d.resultingStatus?.startsWith("understaffed"));
  const infeasibleDays = understaffedDays.filter((d) => d.couldBeCoveredIfAssigned === false);
  const unassignedButFeasibleDays = understaffedDays.filter((d) => d.couldBeCoveredIfAssigned === true);

  // Risk level answers "how hard would this be to solve" — feasibility, not
  // whether it's been solved yet — so a brand-new pending request with an
  // easy same-role backup available reads as Green even before anyone
  // clicks Assign, rather than alarming as Red just because it's unassigned.
  let riskLevel;
  if (totalAffectedWorkingDays === 0 || infeasibleDays.length === 0) riskLevel = "Green";
  else if (infeasibleDays.length === totalAffectedWorkingDays) riskLevel = "Red";
  else if (infeasibleDays.length / totalAffectedWorkingDays <= 1 / 3 + 1e-9) riskLevel = "Yellow";
  else riskLevel = "Orange";

  // Overtime check on whoever ends up covering — real weekly hours straight
  // from the roster (weeklyHoursForStaff already counts the real row.subs
  // assignment itself, since it's genuinely persisted, not a hypothetical
  // on top of it — no separate "current + extra" arithmetic needed anymore).
  // Also tracks the tightest margin to the threshold across all covering
  // weeks (even ones that don't breach), so the score below can reflect
  // "safe with room to spare" vs "safe but right at the line" instead of
  // collapsing both to the same pass/fail.
  const coveringStaffIds = [...new Set(shiftBreakdown.filter((d) => d.coverFound).map((d) => d.coverStaffId))];
  let overtimeSafe = true;
  let tightestMarginHours = null; // smallest (ROSTER_MAX_WEEKLY_HOURS - projected), across covering weeks
  const overtimeDetails = [];
  for (const staffId of coveringStaffIds) {
    for (const weekStart of coveringWeeks[staffId] || []) {
      const projectedWeeklyHours = await weeklyHoursForStaff(staffId, weekStart);
      const margin = ROSTER_MAX_WEEKLY_HOURS - projectedWeeklyHours;
      if (tightestMarginHours === null || margin < tightestMarginHours) tightestMarginHours = margin;
      if (projectedWeeklyHours > ROSTER_MAX_WEEKLY_HOURS) {
        overtimeSafe = false;
        const coverPerson = staffList.find((s) => s.id === staffId);
        overtimeDetails.push({ staffId, name: coverPerson?.name || staffId, weekStart, projectedWeeklyHours });
      }
    }
  }

  // Severity follows feasibility, not real-vs-simulated status: a day
  // nobody's gotten to yet but that has a free same-role backup is a Medium
  // to-do, not a High alarm — those are reserved for days with genuinely no
  // option at all, same or not yet assigned.
  const warnings = understaffedDays.map((d) =>
    d.couldBeCoveredIfAssigned
      ? {
          severity: "Medium",
          message: `${d.ambulance} has no replacement assigned yet for ${d.date} — a same-role backup is available; use Smart Replacement Suggestions to assign one.`,
          date: d.date, ambulance: d.ambulance,
        }
      : {
          severity: "High",
          message: `${d.ambulance} would run with only a ${d.otherRoleWorking ? d.otherRole : "skeleton"} crew on ${d.date} — no available ${role} replacement exists.`,
          date: d.date, ambulance: d.ambulance,
        }
  );
  if (record.mcVerification?.status === "flagged") {
    warnings.push({ severity: "Medium", message: "Medical certificate flagged for manual review.", date: null, ambulance: null });
  }
  for (const o of overtimeDetails) {
    warnings.push({
      severity: "Medium",
      message: `${o.name} would be projected to work ${o.projectedWeeklyHours}h in the week of ${o.weekStart} if assigned as cover — over the ${ROSTER_MAX_WEEKLY_HOURS}h roster threshold.`,
      date: o.weekStart, ambulance: null,
    });
  }

  // Deterministic recommendation, based on FEASIBILITY (can this be staffed
  // at all) rather than whether a Director has already clicked Assign —
  // Reject only fires when there is genuinely no option on every affected
  // day; a feasible-but-not-yet-assigned day is "Approve with Caution",
  // pointing at the manual step still needed, never a silent "Approve" that
  // implies it's already handled.
  let decision, reasons;
  if (totalAffectedWorkingDays === 0) {
    decision = "Approve";
    reasons = ["This leave request does not overlap any day the staff member is currently rostered to work."];
  } else if (infeasibleDays.length === totalAffectedWorkingDays) {
    decision = "Reject";
    reasons = [`No qualified ${role} replacement is available on any of the ${totalAffectedWorkingDays} affected working day(s).`];
  } else if (daysUnderstaffedAfter === 0 && overtimeSafe) {
    decision = "Approve";
    reasons = [`A replacement has already been assigned for every affected working day.`, `No covering staff member would exceed the ${ROSTER_MAX_WEEKLY_HOURS}h/week roster threshold.`];
  } else if (daysUnderstaffedAfter === 0 && !overtimeSafe) {
    decision = "Approve with Caution";
    reasons = [`Coverage is fully assigned, but at least one covering staff member would exceed the ${ROSTER_MAX_WEEKLY_HOURS}h/week roster threshold.`];
  } else if (infeasibleDays.length > 0) {
    decision = "Approve with Caution";
    reasons = [`${infeasibleDays.length} of ${totalAffectedWorkingDays} affected working day(s) have no available ${role} replacement at all — those will run short-staffed regardless.`];
    if (unassignedButFeasibleDays.length > 0) {
      reasons.push(`${unassignedButFeasibleDays.length} more affected day(s) have a same-role backup available but not yet assigned.`);
    }
  } else {
    decision = "Approve with Caution";
    reasons = [`${daysUnderstaffedAfter} of ${totalAffectedWorkingDays} affected working day(s) still need a replacement manually assigned — a same-role backup is available for each.`];
  }
  if (record.mcVerification?.status === "flagged") reasons.push("Medical certificate is flagged for manual review.");

  // Ranked replacement suggestions for the worst-affected day, reusing the
  // existing deterministic weighted scorer unmodified.
  const worstDate =
    shiftBreakdown.find((d) => d.resultingStatus === "understaffed-full")?.date ??
    shiftBreakdown.find((d) => d.resultingStatus === "understaffed-partial")?.date ??
    affectedWorking[0]?.date ??
    null;

  let replacementSuggestions = null;
  if (worstDate) {
    const { start, end } = shiftForDate(worstDate);
    const candidates = await rankCandidates({ role, date: worstDate, start, end, excludeStaffIds: [person.id], limit: 5 });
    replacementSuggestions = {
      rankedForDate: worstDate,
      candidates: candidates.map((c) => ({ ...c, qualifiedForRole: true, availableNow: c.available })),
    };
  }

  // Decision Score — a weighted sum of the real values computed above.
  // Never an invented number; label it "Decision Score (rule-weighted)" in
  // the UI, never "AI confidence". coverageComponent is driven by REAL
  // row.subs assignment (see uncoveredRatio above), so — deliberately —
  // this cannot reach a high score just because a replacement is feasible;
  // it only climbs once someone has actually been assigned.
  const coverageComponent = Math.round(45 * (1 - uncoveredRatio));

  // Bench depth: how many OTHER same-role staff were actually free that day
  // (from the same ranked list shown in Replacement Suggestions), not just
  // whether a cover was found. A single-person bench is riskier than a deep
  // one even when today's cover works out.
  let benchComponent;
  if (!worstDate) {
    benchComponent = 15; // nothing needed covering — bench depth isn't a concern
  } else {
    const availableCount = replacementSuggestions.candidates.filter((c) => c.availableNow).length;
    benchComponent = availableCount >= 3 ? 15 : availableCount === 2 ? 12 : availableCount === 1 ? 8 : 0;
  }

  const conflictComponent = warnings.filter((w) => w.severity === "High").length === 0 ? 20 : 0;

  // Margin to the ROSTER_MAX_WEEKLY_HOURS/week threshold, not just whether it was crossed —
  // tightestMarginHours is null when nobody needed to cover anything.
  let overtimeComponent;
  if (tightestMarginHours === null) overtimeComponent = 10;
  else overtimeComponent = Math.max(0, Math.min(10, Math.round((10 * tightestMarginHours) / ROSTER_SHIFT_HOURS)));

  const documentComponent = record.mcVerification?.status !== "flagged" ? 10 : 0;
  const confidenceScore = coverageComponent + benchComponent + conflictComponent + overtimeComponent + documentComponent;

  return {
    requestId: record.id, status: record.status, coverageStatus: record.coverageStatus,
    staff, leaveBalance, staffMatchFound: true, applicability: "roster-tracked",
    leaveType: record.leaveType, leaveDates: record.leaveDates, ambulanceClaimed: record.ambulance,
    mcDocument: record.mcDocument, mcVerification: record.mcVerification,
    affectedDates: dates, scheduleFound: true, slot, ambulance,
    shiftBreakdown,
    coverage: {
      totalAffectedWorkingDays, daysUnderstaffedAfter, coveragePctBefore, coveragePctAfter,
      coverageDropPct: coveragePctBefore - coveragePctAfter,
    },
    risk: { level: riskLevel, uncoveredRatio },
    recommendation: {
      decision, reasons, confidenceScore,
      scoreBreakdown: { coverageComponent, benchComponent, conflictComponent, overtimeComponent, documentComponent },
    },
    // Exposed alongside warnings (rather than making the frontend re-derive
    // it by scanning warning message text) so DecisionExplanationPanel can
    // show a real pass/fail check instead of guessing from a string match.
    overtimeSafe,
    warnings,
    replacementSuggestions,
    timeline: baseTimeline(record),
    policyNotes: POLICY_NOTES,
  };
}
