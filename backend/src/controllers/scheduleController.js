import { runWeeklyScheduleRelease } from "../services/scheduleService.js";

// Test-only trigger — NOT exposed in the UI. Lets us demo the automatic
// weekly release without waiting for an actual Sunday evening.
export async function runWeeklyRelease(req, res) {
  res.json(await runWeeklyScheduleRelease());
}
