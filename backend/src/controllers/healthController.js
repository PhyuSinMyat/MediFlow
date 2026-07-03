import Staff from "../models/Staff.js";
import Shift from "../models/Shift.js";
import LeaveRequest from "../models/LeaveRequest.js";
import EmergencyBroadcast from "../models/EmergencyBroadcast.js";
import Session from "../models/Session.js";
import SessionHistory from "../models/SessionHistory.js";
import { VERIFY_TOKEN, API_TOKEN, PHONE_ID, DIRECTOR_PHONE } from "../config/env.js";

export async function healthz(req, res) {
  res.json({
    ok:                true,
    verifyToken:       Boolean(VERIFY_TOKEN),
    apiToken:          Boolean(API_TOKEN),
    phoneId:           Boolean(PHONE_ID),
    directorPhone:     Boolean(DIRECTOR_PHONE),
    activeSessions:    await Session.countDocuments(),
    archivedSessions:  await SessionHistory.countDocuments(),
    totalRequests:     await LeaveRequest.countDocuments(),
    totalStaff:        await Staff.countDocuments(),
    totalShifts:       await Shift.countDocuments(),
    openEmergencies:   await EmergencyBroadcast.countDocuments({ status: "open" }),
  });
}
