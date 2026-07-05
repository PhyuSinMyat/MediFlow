// utils/leaveFieldRules.js
// Shared between the WhatsApp bot (botService.js) and the web "Apply for
// Leave" form (leaveController.js) so both entry points enforce identical
// field formats.
export const AMBULANCE_ID_REGEX = /^AMB-\d{2}$/i;
export const LEAVE_TYPES = ["Medical Leave", "Annual Leave", "Emergency Leave", "Unpaid Leave"];
