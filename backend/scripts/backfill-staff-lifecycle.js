// One-time backfill for the Staff employment-lifecycle fields (status,
// hireDate, endDate, statusReason, deletedAt) added alongside onboarding/
// offboarding support. Existing Staff documents predate these fields
// entirely — most read paths use `.lean()`, which does NOT apply Mongoose
// schema defaults to documents already in the database, so without this
// script every existing staff member would come back with `status:
// undefined` instead of the sensible "active" default.
//
// Run with:  node scripts/backfill-staff-lifecycle.js
//
// Safe to re-run — only touches documents that don't already have `status`
// set, so running it twice is a no-op the second time.
// db.js reads process.env.MONGODB_URI directly but never loads .env itself
// (only config/env.js does that, for the running server) — same reason
// migrate.js imports dotenv explicitly, so this script actually finds the
// real connection string instead of silently falling back to a throwaway
// in-memory database.
import dotenv from "dotenv";
dotenv.config();

import { connectDB, disconnectDB } from "../src/db.js";
import Staff from "../src/models/Staff.js";

await connectDB();

const result = await Staff.updateMany(
  { status: { $exists: false } },
  { $set: { status: "active", hireDate: null, endDate: null, statusReason: null, deletedAt: null } }
);

console.log(`Backfilled ${result.modifiedCount} staff record(s) (matched ${result.matchedCount}).`);

await disconnectDB();
process.exit(0);
