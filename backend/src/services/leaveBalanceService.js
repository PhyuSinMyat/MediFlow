// Leave Balance & Accrual — computed on demand from real approved
// LeaveRequest history, never stored as a denormalized field (same "don't
// fabricate, don't let it drift" philosophy as leaveImpactService.js). Entry
// point is computeLeaveBalance, called from leaveImpactService.computeLeaveImpact.
import LeaveRequest from "../models/LeaveRequest.js";
import Staff from "../models/Staff.js";
import { parseLeaveDates } from "../../utils/rotaLeaveDates.js";
import { LEAVE_TYPES } from "../../utils/leaveFieldRules.js";

// Annual entitlement per leave type — every type is capped now (a `null`
// entitlementDays would mean "uncapped/not tracked" and skip enforcement
// entirely in checkLeaveTypeLimit below, which no longer applies to any of
// the 4 real types).
export const LEAVE_POLICY = {
  "Annual Leave": { entitlementDays: 14 },
  "Medical Leave": { entitlementDays: 60 },
  "Emergency Leave": { entitlementDays: 3 },
  "Unpaid Leave": { entitlementDays: 14 },
};

function normPhone(p) {
  return String(p).replace(/\D/g, "");
}

// Counts how many of a parsed leave request's days fall within `year` — a
// request spanning a year boundary (e.g. 30 Dec–2 Jan) should only count the
// days that actually land in the year being queried.
function daysInYear(dates, year) {
  return dates.filter((d) => d.startsWith(String(year))).length;
}

// { staffId, phone, year } -> [{ leaveType, entitlementDays, usedDays, remainingDays }]
// one row per LEAVE_TYPES entry, so the UI can always render a full policy
// table even for leave types the staff member has never taken.
export async function computeLeaveBalance({ phone, year }) {
  const approved = await LeaveRequest.find({ phone: normPhone(phone), status: "approved" }).lean();

  const usedByType = Object.fromEntries(LEAVE_TYPES.map((t) => [t, 0]));
  for (const record of approved) {
    if (!(record.leaveType in usedByType)) continue;
    usedByType[record.leaveType] += daysInYear(parseLeaveDates(record.leaveDates), year);
  }

  return LEAVE_TYPES.map((leaveType) => {
    const entitlementDays = LEAVE_POLICY[leaveType]?.entitlementDays ?? null;
    const usedDays = usedByType[leaveType];
    return {
      leaveType,
      entitlementDays,
      usedDays,
      remainingDays: entitlementDays === null ? null : entitlementDays - usedDays,
    };
  });
}

// Annual Leave is the one policy-bound type where "running low" is a real
// planning concern (Medical Leave is certificate-driven, not something
// staff budget ahead of time; Emergency/Unpaid aren't capped at all — see
// LEAVE_POLICY above) — so this alert is scoped to that type only, rather
// than flagging every low remaining-days count across all four types.
const LOW_BALANCE_THRESHOLD_DAYS = 3;

// Scans every staff member's Annual Leave balance for the given year and
// flags anyone at/under LOW_BALANCE_THRESHOLD_DAYS remaining — proactive
// HR-style alerting rather than the Director discovering it only when a
// request they can't actually grant comes in.
export async function computeLowBalanceAlerts(year) {
  const staffList = await Staff.find().lean();
  const alerts = [];

  for (const person of staffList) {
    const balances = await computeLeaveBalance({ phone: person.phone, year });
    const annual = balances.find((b) => b.leaveType === "Annual Leave");
    if (!annual || annual.remainingDays === null) continue;
    if (annual.remainingDays > LOW_BALANCE_THRESHOLD_DAYS) continue;

    alerts.push({
      staffId: person.id, name: person.name, role: person.role,
      entitlementDays: annual.entitlementDays, usedDays: annual.usedDays, remainingDays: annual.remainingDays,
    });
  }

  return alerts.sort((a, b) => a.remainingDays - b.remainingDays);
}

// Same "cutting it close" threshold as computeLowBalanceAlerts above,
// applied here to whatever's left AFTER this specific request instead of a
// standing balance snapshot.
const WARN_REMAINING_THRESHOLD_DAYS = 3;

// Enforced at both leave-submission entry points (leaveController.create
// for the web form, botService.js for WhatsApp) against real approved-leave
// history — never a guessed/cached count. Every LEAVE_POLICY entry now has
// a real entitlementDays, so all 4 leave types are checked; a `null` here
// would mean "uncapped" and skip enforcement, but none currently are.
export async function checkLeaveTypeLimit({ phone, leaveType, parsedDates }) {
  const entitlementDays = LEAVE_POLICY[leaveType]?.entitlementDays ?? null;
  if (entitlementDays === null) return { allowed: true, warning: null };

  const year = parsedDates[0] ? Number(parsedDates[0].slice(0, 4)) : new Date().getFullYear();
  const requestedDays = daysInYear(parsedDates, year);

  const balances = await computeLeaveBalance({ phone, year });
  const remainingDays = balances.find((b) => b.leaveType === leaveType)?.remainingDays ?? entitlementDays;

  if (requestedDays > remainingDays) {
    return {
      allowed: false,
      error: `This request needs ${requestedDays} day(s) of ${leaveType}, but only ${remainingDays} day(s) remain of the ${entitlementDays}-day ${year} entitlement.`,
    };
  }

  const afterRemaining = remainingDays - requestedDays;
  if (afterRemaining <= WARN_REMAINING_THRESHOLD_DAYS) {
    return {
      allowed: true,
      warning: `This uses ${requestedDays} of your remaining ${remainingDays} day(s) of ${leaveType} for ${year} — only ${afterRemaining} day(s) will be left.`,
    };
  }
  return { allowed: true, warning: null };
}

// Blocks a new request from overlapping any date the staff member already
// has a pending or approved request for — regardless of leave type, since a
// person can't genuinely be on two different (or two overlapping) leave
// requests the same day. Rejected/archived requests never block, since
// they're no longer "in play". Enforced at both submission entry points,
// same as checkLeaveTypeLimit above.
export async function checkNoOverlappingRequest({ phone, parsedDates }) {
  const existing = await LeaveRequest.find({
    phone: normPhone(phone),
    status: { $in: ["pending", "approved"] },
  }).lean();

  for (const record of existing) {
    const overlapDate = parseLeaveDates(record.leaveDates).find((d) => parsedDates.includes(d));
    if (overlapDate) {
      const article = /^[aeiou]/i.test(record.status) ? "an" : "a";
      return {
        allowed: false,
        error: `You already have ${article} ${record.status} ${record.leaveType} request (${record.id}) covering ${overlapDate} — submit or resolve that one first before requesting the same date again.`,
      };
    }
  }
  return { allowed: true };
}
