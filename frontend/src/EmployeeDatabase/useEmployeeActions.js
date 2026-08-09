import { useState } from "react";
import http from "../http.js";
import { showToast } from "../toast.js";

// Every mutating action the Employee Database screen can take — a shared
// busy/toast/refetch wrapper, same shape as LeaveTypeManagement's own
// useLeaveTypeActions.js. `endpoint` for status changes is always the
// dedicated PUT /:id/status route (never the generic update), since only
// that route enforces the allowed-transition/reason rules server-side.
export function useEmployeeActions(onDone) {
  const [busyId, setBusyId] = useState(null);

  async function run(id, fn) {
    setBusyId(id);
    try {
      const res = await fn();
      if (res?.error) { showToast(res.error, "error"); return null; }
      onDone?.();
      return res;
    } finally {
      setBusyId(null);
    }
  }

  return {
    busyId,
    create: (form) => run("create", async () => {
      const res = await http.post("/api/staff", form);
      if (!res?.error) showToast(`${res.name} added to the staff directory.`, "success");
      return res;
    }),
    update: (id, form) => run(id, async () => {
      const res = await http.put(`/api/staff/${id}`, form);
      if (!res?.error) showToast(`${res.name}'s details updated.`, "success");
      return res;
    }),
    updatePattern: (id, pattern, name) => run(id, async () => {
      const res = await http.put(`/api/staff/${id}/pattern`, { pattern });
      if (!res?.error) showToast(`Weekly pattern updated for ${name}.`, "success");
      return res;
    }),
    // `status` is one of "active"|"onboarding"|"offboarding"|"terminated".
    // `reason`/`endDate` are only required by the backend when moving INTO
    // offboarding/terminated — direct one-click transitions (Activate,
    // Reactivate) simply omit them.
    updateStatus: (id, status, name, extra = {}) => run(id, async () => {
      const res = await http.put(`/api/staff/${id}/status`, { status, ...extra });
      if (!res?.error) showToast(`${name} is now ${res.status}.`, "success");
      return res;
    }),
    // Soft delete — sets deletedAt on the backend; the record is never
    // physically removed. See staffController.remove.
    archive: (id, name) => run(id, async () => {
      const res = await http.del(`/api/staff/${id}`);
      if (!res?.error) showToast(res.message || `${name} archived.`, "success");
      return res;
    }),
  };
}
