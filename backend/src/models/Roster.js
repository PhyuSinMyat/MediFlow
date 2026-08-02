import mongoose from "mongoose";

// One saved auto-generated monthly rota per (year, month, role).
// `roster` keeps the exact row shape from the generator:
//   { date:"YYYY-MM-DD", day:"Mon", WOY: 27, D1:"W"|"PH"|"", ... D9 }
// `slotMap` records which real staff member (from the Staff collection)
// fills each slot, e.g. { D1: { staffId:"S-004", name:"Marcus Ho" }, ... }.
// Slots without a matching staff member simply stay unmapped.
const rosterSchema = new mongoose.Schema({
  year:        { type: Number, required: true },
  month:       { type: Number, required: true }, // 1-12
  role:        { type: String, required: true }, // "Driver" | "Paramedic" | ...
  roster:      { type: [mongoose.Schema.Types.Mixed], required: true },
  summary:     { type: mongoose.Schema.Types.Mixed, required: true },
  slotMap:     { type: mongoose.Schema.Types.Mixed, default: {} },
  // Publish workflow: staff can only ever see rotas with status "published".
  // A freshly (re)generated or edited rota is always a "draft".
  status:      { type: String, default: "draft", enum: ["draft", "published"] },
  publishedAt: { type: Date, default: null },
  publishedBy: { type: String, default: "" },
  // Snapshot of { roster, slotMap } as it was at the moment of publishing, so
  // the Director can see exactly what changed in the draft since staff last
  // saw it (draft-vs-published diff). Null until first published.
  publishedSnapshot: { type: mongoose.Schema.Types.Mixed, default: null },
  generatedBy: { type: String, default: "" }, // director user id/email
  generatedAt: { type: Date, default: Date.now },
});

// Regenerating the same month+role replaces the old one (upsert in the service).
rosterSchema.index({ year: 1, month: 1, role: 1 }, { unique: true });

export default mongoose.model("Roster", rosterSchema);
