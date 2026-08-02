// controllers/rotaController.js
// HTTP layer for the auto-rota feature.
//   Director-only:  generate, view drafts, edit cells, publish, CSV, AI query
//   Any staff:      /my — their own month from the PUBLISHED rota only
// Role enforcement lives in routes/rotaRoutes.js.

import {
  generateMonth, getSavedRota, editRotaCell, assignRotaSlot, assignRotaShift,
  clearRotaShift, publishMonth, unpublishMonth, getMyMonth, calculateStaffHours, restoreRota,
} from "../services/rotaService.js";
import { rosterToCSV } from "../../utils/rotaCsvUtils.js";
import { queryRosterWithAI } from "../services/rotaAiService.js";
import { getPolicies, getApplicablePolicy, setPolicy, nextMonthKey } from "../services/restPolicyService.js";
import { ensureYearHolidays } from "../services/rotaHolidayService.js";
import { triggerConflictRescan } from "../services/scheduleService.js";
import { logDecision } from "../services/decisionLogService.js";
import { validateRosterForPublish } from "../services/rosterValidationService.js";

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
    triggerConflictRescan(ym.year, ym.month);

    await logDecision({
      decisionType: "schedule_optimised",
      decidedBy: req.user?.name || req.user?.email || req.user?.sub || "",
      decidedByRole: "Operations Director",
      reason: `Auto-generated Driver + Paramedic schedule for ${ym.month}/${ym.year}`,
      status: "Generated",
      after: { year: ym.year, month: ym.month, status: "draft" },
      sourceType: "Roster",
      sourceId: `${ym.year}-${ym.month}`,
    }).catch((err) => console.error("❌ decision log error (rota generate):", err.message));
  } catch (err) {
    console.error("❌ rota generate error:", err.message);
    res.status(500).json({ error: "Failed to generate rota" });
  }
}

// GET /api/rota/rest-policy?year=&month= — the weekend rest-day policy: the
// full change history, plus which one currently governs the given month (or
// the current month if none is supplied).
export async function getRestPolicy(req, res) {
  const now = new Date();
  const year = parseInt(req.query.year, 10) || now.getFullYear();
  const month = parseInt(req.query.month, 10) || now.getMonth() + 1;
  res.json({
    history: await getPolicies(),
    applicable: await getApplicablePolicy(year, month),
    // The earliest month a change may take effect from — the current month and
    // earlier are locked (their schedule is already live).
    nextEditableMonth: nextMonthKey(),
  });
}

// GET /api/rota/holidays?year=&month=&refresh= — the public holidays used by
// the auto-rota, fetched automatically and cached (see rotaHolidayService).
// refresh=1 re-fetches from the live source. `month` narrows to one month.
export async function holidays(req, res) {
  const now = new Date();
  const year = parseInt(req.query.year, 10) || now.getFullYear();
  const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
  try {
    const all = await ensureYearHolidays(year, { forceRefresh });
    const month = parseInt(req.query.month, 10);
    const list = month >= 1 && month <= 12
      ? all.filter((h) => Number(h.date.split("-")[1]) === month)
      : all;
    res.json({ year, holidays: list });
  } catch (err) {
    res.status(500).json({ error: "Failed to load public holidays" });
  }
}

// PUT /api/rota/rest-policy  { effectiveFrom:"YYYY-MM", offsets:[…] }
// Sets which surrounding weekdays a weekend-working crew gets off (as day
// offsets relative to the worked Saturday), from the chosen month onwards.
// Does NOT retroactively rewrite already-generated months — the Director
// regenerates any affected month to apply it.
export async function setRestPolicy(req, res) {
  const { effectiveFrom, offsets } = req.body;
  try {
    const history = await setPolicy({
      effectiveFrom, offsets,
      setBy: req.user?.name || req.user?.email || req.user?.sub || "",
    });
    res.json({ message: `Rest-day policy saved, effective ${effectiveFrom}. Regenerate that month (and later) to apply it.`, history });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}

// GET /api/rota/hours?year=2026&month=7 — real per-staff hours for the
// month, crediting actual coverage (subs), not just nominal slot holders.
export async function hours(req, res) {
  const ym = parseYearMonth(req.query);
  if (!ym) return res.status(400).json({ error: "Valid year and month (1-12) are required" });
  res.json(await calculateStaffHours(ym.year, ym.month));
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
    triggerConflictRescan(ym.year, ym.month);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}

// PUT /api/rota/slot  { year, month, role, slot, staffId }
// Director edit — reassigns which staff member fills an ambulance slot.
export async function assignSlot(req, res) {
  const ym = parseYearMonth(req.body);
  const { role, slot, staffId } = req.body;
  if (!ym || !role || !slot || !staffId) {
    return res.status(400).json({ error: "year, month, role, slot and staffId are required" });
  }

  try {
    const updated = await assignRotaSlot({ ...ym, role, slot, staffId });
    res.json(updated);
    triggerConflictRescan(ym.year, ym.month);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}

// PUT /api/rota/shift  { year, month, role, date, slot, staffId }
// Director edit — adds a one-off shift for ONE date only; every other day
// and the month-wide slotMap are untouched.
export async function assignShift(req, res) {
  const ym = parseYearMonth(req.body);
  const { role, date, slot, staffId } = req.body;
  if (!ym || !role || !date || !slot || !staffId) {
    return res.status(400).json({ error: "year, month, role, date, slot and staffId are required" });
  }

  try {
    const updated = await assignRotaShift({ ...ym, role, date, slot, staffId });
    res.json(updated);
    triggerConflictRescan(ym.year, ym.month);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}

// PUT /api/rota/shift/clear  { year, month, role, date, slot }
export async function clearShift(req, res) {
  const ym = parseYearMonth(req.body);
  const { role, date, slot } = req.body;
  if (!ym || !role || !date || !slot) {
    return res.status(400).json({ error: "year, month, role, date and slot are required" });
  }

  try {
    const updated = await clearRotaShift({ ...ym, role, date, slot });
    res.json(updated);
    triggerConflictRescan(ym.year, ym.month);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}

// PUT /api/rota/restore  { year, month, role, roster, slotMap, status }
// Discard changes — overwrite a role's schedule with a snapshot the client
// captured when it entered edit mode, reverting every edit made this session.
export async function restore(req, res) {
  const ym = parseYearMonth(req.body);
  const { role, roster, slotMap, status } = req.body;
  if (!ym || !role || !Array.isArray(roster) || !slotMap) {
    return res.status(400).json({ error: "year, month, role, roster and slotMap are required" });
  }

  try {
    const updated = await restoreRota({ ...ym, role, roster, slotMap, status });
    res.json(updated);
    triggerConflictRescan(ym.year, ym.month);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}

// GET /api/rota/validate?year=&month=
// Constraint Validation Engine — read-only pre-publish check (driver/
// paramedic assigned, leave respected, no duplicate shifts, weekly hours,
// certification match, ambulance operational). Also called by publish()
// below as the actual publish gate, so the two can never drift apart.
export async function validate(req, res) {
  const ym = parseYearMonth(req.query);
  if (!ym) return res.status(400).json({ error: "Valid year and month (1-12) are required" });
  res.json(await validateRosterForPublish(ym.year, ym.month));
}

// POST /api/rota/publish  { year, month, force? }
// Publishes Driver + Paramedic rotas together — only then can staff see them.
// Blocked by the Constraint Validation Engine unless every check passes, or
// the Director explicitly overrides with force:true (still logged as such).
export async function publish(req, res) {
  const ym = parseYearMonth(req.body);
  if (!ym) return res.status(400).json({ error: "Valid year and month (1-12) are required" });

  const validation = await validateRosterForPublish(ym.year, ym.month);
  if (!validation.readyToPublish && !req.body.force) {
    return res.status(409).json({ error: "Schedule validation failed — see the failing checks before publishing.", validation });
  }

  try {
    const result = await publishMonth({ ...ym, publishedBy: req.user?.email || req.user?.sub || "" });
    res.json({ message: `Schedule for ${ym.year}-${ym.month} published.`, ...result });

    await logDecision({
      decisionType: "schedule_published",
      decidedBy: req.user?.name || req.user?.email || req.user?.sub || "",
      decidedByRole: "Operations Director",
      reason: `Published the ${ym.month}/${ym.year} schedule (${result.published} roster document(s))`
        + (validation.readyToPublish ? "" : ` — OVERRIDDEN: published despite ${validation.checks.filter((c) => !c.pass).length} failing validation check(s)`),
      status: "Published",
      before: { status: "draft" },
      after: { status: "published" },
      sourceType: "Roster",
      sourceId: `${ym.year}-${ym.month}`,
    }).catch((err) => console.error("❌ decision log error (rota publish):", err.message));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}

// POST /api/rota/unpublish  { year, month }
// Pull a published month back to draft so staff can no longer see it.
export async function unpublish(req, res) {
  const ym = parseYearMonth(req.body);
  if (!ym) return res.status(400).json({ error: "Valid year and month (1-12) are required" });

  try {
    const result = await unpublishMonth(ym);
    res.json({ message: `Schedule for ${ym.year}-${ym.month} unpublished — hidden from staff.`, ...result });

    await logDecision({
      decisionType: "schedule_published",
      decidedBy: req.user?.name || req.user?.email || req.user?.sub || "",
      decidedByRole: "Operations Director",
      reason: `Unpublished the ${ym.month}/${ym.year} schedule (${result.unpublished} roster document(s)) — back to draft`,
      status: "Draft",
      before: { status: "published" },
      after: { status: "draft" },
      sourceType: "Roster",
      sourceId: `${ym.year}-${ym.month}`,
    }).catch((err) => console.error("❌ decision log error (rota unpublish):", err.message));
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
