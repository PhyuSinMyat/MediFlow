// controllers/rotaController.js
// HTTP layer for the auto-rota feature (Ops Director only — enforced in
// routes/rotaRoutes.js via requireRole("director")).

import { generateAndSaveRota, getSavedRota } from "../services/rotaService.js";
import { rosterToCSV } from "../utils/rotaCsvUtils.js";
import { queryRosterWithAI } from "../services/rotaAiService.js";

function parseYearMonth(source) {
  const year = parseInt(source.year, 10);
  const month = parseInt(source.month, 10);
  if (!year || !month || month < 1 || month > 12) return null;
  return { year, month };
}

// POST /api/rota/generate  { year, month, role }
// Generates the monthly rota, saves it into MongoDB (replacing any previous
// rota for the same month+role), and returns it.
export async function generate(req, res) {
  const ym = parseYearMonth(req.body);
  if (!ym) return res.status(400).json({ error: "Valid year and month (1-12) are required" });

  const role = (req.body.role || "Driver").trim();

  try {
    const saved = await generateAndSaveRota({
      ...ym,
      role,
      generatedBy: req.user?.email || req.user?.id || "",
    });
    res.json(saved);
  } catch (err) {
    console.error("❌ rota generate error:", err.message);
    res.status(500).json({ error: "Failed to generate rota" });
  }
}

// GET /api/rota?year=2026&month=7&role=Driver
// Returns the saved rota for that month+role, or 404 if none generated yet.
export async function getRota(req, res) {
  const ym = parseYearMonth(req.query);
  if (!ym) return res.status(400).json({ error: "Valid year and month (1-12) are required" });

  const role = (req.query.role || "Driver").trim();
  const rota = await getSavedRota({ ...ym, role });
  if (!rota) return res.status(404).json({ error: "No rota generated for that month yet" });

  res.json(rota);
}

// GET /api/rota/csv?year=2026&month=7&role=Driver
// Downloads the saved rota as CSV (with real staff names in the headers).
export async function downloadCsv(req, res) {
  const ym = parseYearMonth(req.query);
  if (!ym) return res.status(400).json({ error: "Valid year and month (1-12) are required" });

  const role = (req.query.role || "Driver").trim();
  const rota = await getSavedRota({ ...ym, role });
  if (!rota) return res.status(404).json({ error: "No rota generated for that month yet" });

  const csv = rosterToCSV(rota.roster, rota.summary, rota.slotMap);
  res.setHeader("Content-Type", "text/csv");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename=rota-${role.toLowerCase()}-${ym.year}-${ym.month}.csv`
  );
  res.send(csv);
}

// POST /api/rota/query-ai  { year, month, role, question }
// Optional AI analysis of a saved rota. Requires OPENROUTER_API_KEY in .env.
export async function queryAi(req, res) {
  const ym = parseYearMonth(req.body);
  const { question } = req.body;
  if (!ym || !question) {
    return res.status(400).json({ error: "year, month and question are required" });
  }

  const role = (req.body.role || "Driver").trim();
  const rota = await getSavedRota({ ...ym, role });
  if (!rota) return res.status(404).json({ error: "No rota generated for that month yet" });

  try {
    const answer = await queryRosterWithAI(rota.roster, rota.summary, question);
    res.json({ answer });
  } catch (err) {
    console.error("❌ rota AI error:", err.message);
    res.status(500).json({ error: err.message });
  }
}
