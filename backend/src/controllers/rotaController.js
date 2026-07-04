// controllers/rotaController.js
// HTTP layer for the auto-rota feature.
//   Director-only:  generate, view drafts, edit cells, publish, CSV, AI query
//   Any staff:      /my — their own month from the PUBLISHED rota only
// Role enforcement lives in routes/rotaRoutes.js.

import {
  generateMonth, getSavedRota, editRotaCell, publishMonth, getMyMonth,
} from "../services/rotaService.js";
import { rosterToCSV } from "../../utils/rotaCsvUtils.js";
import { queryRosterWithAI } from "../services/rotaAiService.js";

function parseYearMonth(source) {
  const year = parseInt(source.year, 10);
  const month = parseInt(source.month, 10);
  if (!year || !month || month < 1 || month > 12) return null;
  return { year, month };
}

// POST /api/rota/generate  { year, month }
// Generates DRAFT rotas for Drivers AND Paramedics (same rotation logic,
// paired by slot/ambulance), applying approved leave from the database.
export async function generate(req, res) {
  const ym = parseYearMonth(req.body);
  if (!ym) return res.status(400).json({ error: "Valid year and month (1-12) are required" });

  try {
    const result = await generateMonth({ ...ym, generatedBy: req.user?.email || req.user?.sub || "" });
    res.json(result);
  } catch (err) {
    console.error("❌ rota generate error:", err.message);
    res.status(500).json({ error: "Failed to generate rota" });
  }
}

// GET /api/rota?year=2026&month=7&role=Driver — director view (draft or published)
export async function getRota(req, res) {
  const ym = parseYearMonth(req.query);
  if (!ym) return res.status(400).json({ error: "Valid year and month (1-12) are required" });

  const role = (req.query.role || "Driver").trim();
  const rota = await getSavedRota({ ...ym, role });
  if (!rota) return res.status(404).json({ error: "No rota generated for that month yet" });

  res.json(rota);
}

// PUT /api/rota/cell  { year, month, role, date, slot, value }
// Director edit — any edit flips the rota back to draft until re-published.
export async function editCell(req, res) {
  const ym = parseYearMonth(req.body);
  const { role, date, slot, value } = req.body;
  if (!ym || !role || !date || !slot || value === undefined) {
    return res.status(400).json({ error: "year, month, role, date, slot and value are required" });
  }

  try {
    const updated = await editRotaCell({ ...ym, role, date, slot, value });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}

// POST /api/rota/publish  { year, month }
// Publishes Driver + Paramedic rotas together — only then can staff see them.
export async function publish(req, res) {
  const ym = parseYearMonth(req.body);
  if (!ym) return res.status(400).json({ error: "Valid year and month (1-12) are required" });

  try {
    const result = await publishMonth({ ...ym, publishedBy: req.user?.email || req.user?.sub || "" });
    res.json({ message: `Schedule for ${ym.year}-${ym.month} published.`, ...result });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}

// GET /api/rota/my?year=2026&month=7 — staff portal calendar.
// Serves ONLY published rotas; drafts return 403 ("not published yet").
export async function myMonth(req, res) {
  const ym = parseYearMonth(req.query);
  if (!ym) return res.status(400).json({ error: "Valid year and month (1-12) are required" });

  const staffId = req.user?.staffId;
  if (!staffId) return res.status(403).json({ error: "No staff record linked to this account" });

  const result = await getMyMonth({ staffId, ...ym });
  if (result.error) return res.status(result.code || 400).json({ error: result.error });
  res.json(result);
}

// GET /api/rota/csv?year=2026&month=7&role=Driver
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

// POST /api/rota/query-ai  { year, month, role, question } — optional AI analysis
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
