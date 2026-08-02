import mongoose from "mongoose";

// Cached public-holiday set for a whole year, so the auto-rota doesn't depend
// on anyone hand-maintaining a JSON file. Populated automatically the first
// time a year is needed (see rotaHolidayService.ensureYearHolidays): fetched
// from a public Singapore public-holiday API, and only falling back to the
// bundled holidays.json if that fetch fails. Re-fetchable on demand.
const holidaySchema = new mongoose.Schema({
  year:      { type: Number, required: true, unique: true, index: true },
  // "api" (fetched live) or "fallback" (bundled holidays.json) — lets the UI
  // show where the dates came from, and lets a refresh replace a stale fallback.
  source:    { type: String, default: "api" },
  holidays:  { type: [{ date: String, name: String }], default: [] }, // date = "YYYY-MM-DD"
  fetchedAt: { type: Date, default: Date.now },
});

export default mongoose.model("Holiday", holidaySchema);
