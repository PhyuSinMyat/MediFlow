import bcrypt from "bcryptjs";
import Staff from "../models/Staff.js";
import User from "../models/User.js";
import Conflict from "../models/Conflict.js";

// Default weekly shift template, used only to seed a handful of staff into a
// brand-new (empty) database. Existing data lives in MongoDB, not here.
const DEFAULT_PATTERN = {
  mon: { start: "08:00", end: "20:00", ambulance: "AMB-01" },
  tue: null,
  wed: { start: "08:00", end: "20:00", ambulance: "AMB-01" },
  thu: null,
  fri: { start: "08:00", end: "20:00", ambulance: "AMB-02" },
  sat: null,
  sun: null,
};

const SEED_STAFF = [
  { id: "S-001", name: "Kumar Raj",   phone: "6591234501", role: "Paramedic", pattern: DEFAULT_PATTERN },
  { id: "S-002", name: "Nur Aisyah",  phone: "6591234502", role: "Paramedic", pattern: DEFAULT_PATTERN },
  { id: "S-003", name: "Sarah Lim",   phone: "6591234503", role: "EMT",       pattern: DEFAULT_PATTERN },
  { id: "S-004", name: "Marcus Ho",   phone: "6591234504", role: "Driver",    pattern: DEFAULT_PATTERN },
];

export async function seedIfEmpty() {
  if ((await Staff.countDocuments()) === 0) {
    await Staff.insertMany(SEED_STAFF);
    console.log(`🌱 Seeded ${SEED_STAFF.length} default staff into an empty database`);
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
      { id: "C-003", type: "Rest Period Breach", staff: "Daniel Tan",  shift1: "AMB-01 20:00 end",   shift2: "Next shift 04:00",   date: "2026-05-26", severity: "High" },
      { id: "C-004", type: "Understaffed Crew",  staff: "AMB-04 crew", shift1: "06:00–18:00",        shift2: "Missing medic",      date: "2026-05-25", severity: "Medium" },
      { id: "C-005", type: "Skill Mismatch",     staff: "Reza Malik",  shift1: "AMB-04 driver slot", shift2: "Req. paramedic",     date: "2026-05-27", severity: "Low" },
    ]);
    console.log("🌱 Seeded 5 sample conflicts into an empty database");
  }
}
