import bcrypt from "bcryptjs";
import Staff from "../models/Staff.js";
import User from "../models/User.js";
import Conflict from "../models/Conflict.js";
import LeaveType from "../models/LeaveType.js";
import { LEAVE_TYPES } from "../../utils/leaveFieldRules.js";

// Default weekly shift template, used only to seed a handful of staff into a
// brand-new (empty) database. Existing data lives in MongoDB, not here.
const DEFAULT_PATTERN = {
  mon: { start: "08:00", end: "18:00", ambulance: "AMB-01" },
  tue: null,
  wed: { start: "08:00", end: "18:00", ambulance: "AMB-01" },
  thu: null,
  fri: { start: "08:00", end: "18:00", ambulance: "AMB-02" },
  sat: null,
  sun: null,
};

// Full staff complement: 9 Paramedics + 9 Drivers so every ambulance slot
// (D1–D9 per role) maps to a named person instead of showing "unassigned",
// plus one EMT. Slot mapping sorts by id per role, so ids are kept stable:
// Paramedics = S-001, S-002, S-005..S-011 · Drivers = S-004, S-012..S-019.
const SEED_STAFF = [
  // Paramedics (9)
  { id: "S-001", name: "Kumar Raj",      phone: "6591234501", role: "Paramedic", pattern: DEFAULT_PATTERN },
  { id: "S-002", name: "Nur Aisyah",     phone: "6591234502", role: "Paramedic", pattern: DEFAULT_PATTERN },
  { id: "S-005", name: "Priya Nair",     phone: "6591234505", role: "Paramedic", pattern: DEFAULT_PATTERN },
  { id: "S-006", name: "Siti Rahimah",   phone: "6591234506", role: "Paramedic", pattern: DEFAULT_PATTERN },
  { id: "S-007", name: "Ryan Chong",     phone: "6591234507", role: "Paramedic", pattern: DEFAULT_PATTERN },
  { id: "S-008", name: "Deepa Krishnan", phone: "6591234508", role: "Paramedic", pattern: DEFAULT_PATTERN },
  { id: "S-009", name: "Benjamin Ong",   phone: "6591234509", role: "Paramedic", pattern: DEFAULT_PATTERN },
  { id: "S-010", name: "Grace Teo",      phone: "6591234510", role: "Paramedic", pattern: DEFAULT_PATTERN },
  { id: "S-011", name: "Farhan Yusof",   phone: "6591234511", role: "Paramedic", pattern: DEFAULT_PATTERN },
  // EMT
  { id: "S-003", name: "Sarah Lim",      phone: "6591234503", role: "EMT",       pattern: DEFAULT_PATTERN },
  // Drivers (9)
  { id: "S-004", name: "Marcus Ho",      phone: "6591234504", role: "Driver",    pattern: DEFAULT_PATTERN },
  { id: "S-012", name: "Daniel Tan",     phone: "6591234512", role: "Driver",    pattern: DEFAULT_PATTERN },
  { id: "S-013", name: "Reza Malik",     phone: "6591234513", role: "Driver",    pattern: DEFAULT_PATTERN },
  { id: "S-014", name: "Jamal Hassan",   phone: "6591234514", role: "Driver",    pattern: DEFAULT_PATTERN },
  { id: "S-015", name: "Ahmad Faizal",   phone: "6591234515", role: "Driver",    pattern: DEFAULT_PATTERN },
  { id: "S-016", name: "Desmond Lee",    phone: "6591234516", role: "Driver",    pattern: DEFAULT_PATTERN },
  { id: "S-017", name: "Vikram Pillai",  phone: "6591234517", role: "Driver",    pattern: DEFAULT_PATTERN },
  { id: "S-018", name: "Terry Chua",     phone: "6591234518", role: "Driver",    pattern: DEFAULT_PATTERN },
  { id: "S-019", name: "Hafiz Rahman",   phone: "6591234519", role: "Driver",    pattern: DEFAULT_PATTERN },
  // Part-time Drivers (3) — no recurring `pattern`: they only work days the
  // Director has approved via their submitted WhatsApp availability (see
  // models/Availability.js), so emergencyService gates broadcasts to them on
  // that instead of assuming they're always on shift like full-timers.
  // Tan and Daniel's numbers are placeholders — replace with their real
  // WhatsApp numbers before relying on the availability flow for them.
  { id: "S-020", name: "Parinitha", phone: "6588094195", role: "Driver", pattern: null, employmentType: "part-time" },
  { id: "S-021", name: "Tan",       phone: "6588094196", role: "Driver", pattern: null, employmentType: "part-time" },
  { id: "S-022", name: "Daniel",    phone: "6588094197", role: "Driver", pattern: null, employmentType: "part-time" },
];

export async function seedIfEmpty() {
  // Top-up rather than empty-only: insert any seed staff whose id is missing,
  // leaving records that already exist (possibly edited by the Director) alone.
  let inserted = 0;
  for (const person of SEED_STAFF) {
    const res = await Staff.updateOne(
      { id: person.id },
      { $setOnInsert: person },
      { upsert: true }
    );
    if (res.upsertedCount) inserted++;
  }
  if (inserted > 0) {
    console.log(`🌱 Seeded ${inserted} staff (roster now has a named crew for every ambulance slot)`);
  }

  // Demo login accounts — seeded once into an empty User collection. Passwords
  // are for local/demo use only; rotate them before any real deployment.
  if ((await User.countDocuments()) === 0) {
    await User.insertMany([
      {
        email: "director@efar.com.sg",
        passwordHash: await bcrypt.hash("director123", 10),
        name: "Operations Director",
        portal: "director",
        role: null,
        staffId: null,
      },
      {
        email: "kumar.raj@efar.com.sg",
        passwordHash: await bcrypt.hash("paramedic123", 10),
        name: "Kumar Raj",
        portal: "staff",
        role: "Paramedic",
        staffId: "S-001",
      },
    ]);
    console.log("🌱 Seeded 2 demo login accounts (director@efar.com.sg / kumar.raj@efar.com.sg)");
  }

  if ((await Conflict.countDocuments()) === 0) {
    await Conflict.insertMany([
      { id: "C-001", type: "Double Booking",     staff: "Nur Aisyah",  shift1: "AMB-01 08:00–20:00", shift2: "AMB-03 07:00–19:00", date: "2026-05-25", severity: "High" },
      { id: "C-002", type: "Overtime Breach",    staff: "Kumar Raj",   shift1: "AMB-02 07:00–19:00", shift2: "Extended +2hrs",     date: "2026-05-25", severity: "Medium" },
      { id: "C-004", type: "Understaffed Crew",  staff: "AMB-04 crew", shift1: "06:00–18:00",        shift2: "Missing medic",      date: "2026-05-25", severity: "Medium" },
    ]);
    console.log("🌱 Seeded 3 sample conflicts into an empty database");
  }

  // The original 4 hardcoded leave types, seeded once as Released+Enabled so
  // staff-facing behavior is unchanged on rollout — LeaveType is now the
  // live source of truth (leaveController.js looks it up per submission);
  // LEAVE_TYPES here is just the one-time seed list, no longer read at
  // request time.
  if ((await LeaveType.countDocuments()) === 0) {
    const MAX_DAYS = { "Medical Leave": 14, "Annual Leave": 14 }; // Emergency/Unpaid Leave: unlimited/not tracked
    const REQUIRES_DOCUMENT = { "Medical Leave": true };
    await LeaveType.insertMany(LEAVE_TYPES.map((name, i) => ({
      id: `LT-00${i + 1}`,
      name,
      description: "",
      maxDays: MAX_DAYS[name] ?? null,
      requiresDocument: !!REQUIRES_DOCUMENT[name],
      releaseStatus: "Released",
      enabledStatus: "Enabled",
      deletedAt: null,
    })));
    console.log(`🌱 Seeded ${LEAVE_TYPES.length} default leave types`);
  }
}
