import Staff, { ACTIVE_STAFF_FILTER } from "../models/Staff.js";
import LeaveRequest from "../models/LeaveRequest.js";
import Conflict from "../models/Conflict.js";
import Shift from "../models/Shift.js";
import Roster from "../models/Roster.js";
import EmergencyBroadcast from "../models/EmergencyBroadcast.js";
import { ambulanceForSlot } from "./rotaService.js";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Enterprise Global Workforce Search — one case-insensitive substring match
// across every module a Director actually needs to jump to. There's no
// dedicated Ambulance collection in this app (ambulance identity is derived
// from Roster slots via ambulanceForSlot, see rotaService.js), so
// "ambulances" here is the same real, already-in-use ID space (AMB-01..09
// plus anything ad-hoc logged on a Shift/Conflict/EmergencyBroadcast),
// never an invented fleet list.
export async function globalSearch(query) {
  const q = query.trim();
  if (q.length < 2) return { employees: [], leaveRequests: [], conflicts: [], ambulances: [], schedules: [] };

  const re = new RegExp(escapeRegExp(q), "i");

  const [staff, leave, conflicts, shiftAmbulances, conflictAmbulances, broadcastAmbulances, rosters] = await Promise.all([
    // Global search's "employees" results are the current directory —
    // excludes archived/terminated staff, same as the Staff Directory's own
    // default list view.
    Staff.find({ ...ACTIVE_STAFF_FILTER, $or: [{ name: re }, { id: re }, { phone: re }, { role: re }] }).lean(),
    LeaveRequest.find({ $or: [{ fullName: re }, { id: re }, { leaveType: re }, { status: re }, { ambulance: re }] }).lean(),
    Conflict.find({ $or: [{ staff: re }, { type: re }, { ambulance: re }, { id: re }] }).lean(),
    Shift.distinct("ambulance"),
    Conflict.distinct("ambulance"),
    EmergencyBroadcast.distinct("ambulance"),
    Roster.find().lean(),
  ]);

  const ambulanceIds = new Set([
    ...Array.from({ length: 9 }, (_, i) => ambulanceForSlot(i + 1)), // real roster-tracked slots D1-D9
    ...shiftAmbulances,
    ...conflictAmbulances.flatMap((a) => (a || "").split(",").map((s) => s.trim())),
    ...broadcastAmbulances,
  ].filter(Boolean));

  const ambulances = [...ambulanceIds]
    .filter((id) => re.test(id))
    .map((id) => ({ kind: "ambulance", id, label: id }));

  const schedules = rosters
    .map((r) => ({
      kind: "schedule", id: `${r.year}-${r.month}-${r.role}`,
      year: r.year, month: r.month, role: r.role, status: r.status,
      label: `${MONTH_NAMES[r.month - 1]} ${r.year} — ${r.role}`,
    }))
    .filter((s) => re.test(s.label) || re.test(String(s.year)) || re.test(s.role) || re.test(s.status));

  return {
    employees: staff.map((s) => ({ kind: "employee", id: s.id, name: s.name, role: s.role, phone: s.phone })),
    leaveRequests: leave.map((l) => ({
      kind: "leave", id: l.id, fullName: l.fullName, leaveType: l.leaveType, status: l.status,
      leaveDates: l.leaveDates, ambulance: l.ambulance,
    })),
    conflicts: conflicts.map((c) => ({
      kind: "conflict", id: c.id, type: c.type, staff: c.staff, ambulance: c.ambulance,
      severity: c.severity, status: c.status,
    })),
    ambulances,
    schedules,
  };
}
