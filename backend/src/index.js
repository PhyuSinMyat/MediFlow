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
