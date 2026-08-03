import express from "express";
import cors    from "cors";
import { createServer } from "http";
import { PORT, VERIFY_TOKEN, API_TOKEN, PHONE_ID, ALLOWED_ORIGINS } from "./config/env.js";
import { connectDB } from "./db.js";
import { initRealtime } from "./services/realtimeService.js";
import { startBackgroundJobs } from "./services/scheduleService.js";
import { expireStaleOpenBroadcasts } from "./services/emergencyService.js";
import { seedIfEmpty } from "./data/seed.js";
import { mountRoutes } from "./routes/index.js";

const app = express();

const corsOptions = {
  origin: ALLOWED_ORIGINS.includes("*") ? true : ALLOWED_ORIGINS,
  optionsSuccessStatus: 200,
};
app.use(cors(corsOptions));
app.options("*", cors(corsOptions));
app.use(express.json());

// Single global broadcast, no rooms/auth — this is a one-Director-dashboard
// demo. Events carry no business payload; the client just refetches
// GET /api/emergency on receipt, so the socket layer never duplicates
// business logic. See services/realtimeService.js.
const httpServer = createServer(app);
initRealtime(httpServer, ALLOWED_ORIGINS);

mountRoutes(app);

// Catches anything that reaches next(err) — Express 4 forwards a
// synchronous throw in a route handler here automatically, turning it into
// clean JSON instead of Express's default HTML error page.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  console.error("❌ Unhandled route error:", err?.message || err);
  res.status(500).json({ error: "Something went wrong. Please try again." });
});

// Express 4 does NOT forward a rejected promise from an async route handler
// to the middleware above — it becomes an unhandled rejection with no
// req/res to respond to. This can't send a client a response, but it stops
// a transient failure (e.g. the MongoDB Atlas connection blips seen during
// development) from surfacing only as a silently hung request with nothing
// in the logs explaining why.
process.on("unhandledRejection", (err) => {
  console.error("❌ Unhandled promise rejection:", err?.message || err);
});
process.on("uncaughtException", (err) => {
  console.error("❌ Uncaught exception:", err?.message || err);
});

await connectDB();
await seedIfEmpty();
await expireStaleOpenBroadcasts();
startBackgroundJobs();

httpServer.listen(PORT, () => {
  console.log(`\n${"=".repeat(55)}`);
  console.log(`✅  EFAR Bot Server running on port ${PORT} (Socket.IO attached)`);
  console.log(`${"=".repeat(55)}`);
  console.log(`   VERIFY_TOKEN   : ${VERIFY_TOKEN ? "✓ " + VERIFY_TOKEN : "✗ MISSING"}`);
  console.log(`   ACCESS_TOKEN   : ${API_TOKEN    ? "✓ set"             : "✗ MISSING"}`);
  console.log(`   PHONE_NUMBER_ID: ${PHONE_ID     ? "✓ " + PHONE_ID     : "✗ MISSING"}`);
  console.log(`${"=".repeat(55)}`);
  console.log(`   POST /webhook        — receive WA messages`);
  console.log(`   GET  /webhook        — Meta verification`);
  console.log(`   GET  /healthz        — health check`);
  console.log(`   GET  /debug/sessions — active bot sessions`);
  console.log(`   GET  /api/leave/pending — pending approvals`);
  console.log(`   GET  /api/staff  · POST /api/staff · PUT /api/staff/:id/pattern`);
  console.log(`   GET  /api/shifts (auto-generated weekly from staff patterns)`);
  console.log(`   GET  /api/emergency · POST /api/emergency/broadcast`);
  console.log(`${"=".repeat(55)}\n`);
});
