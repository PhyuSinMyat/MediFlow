import { useState } from "react";
import http from "../http.js";
import { showToast } from "../toast.js";

// Every mutating action the Leave Type admin screen can take — a shared
// busy/toast/refetch wrapper, same shape as ConflictCenter's
// useConflictActions.js. Status changes (releaseStatus/enabledStatus) go
// through the regular update() — the backend only exposes 4 REST endpoints
// (GET/POST/PUT/DELETE), no separate toggle sub-routes.
export function useLeaveTypeActions(onDone) {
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
      const res = await http.post("/api/leave-types", form);
      if (!res?.error) showToast("Leave type created.", "success");
      return res;
    }),
    // `undo` (optional) is a callback that re-applies the pre-change form —
    // used by the quick status-toggle actions (Release/Unrelease/Enable/
    // Disable) so a one-click change can be reverted straight from the
    // toast, without needing to reopen the record and edit it back manually.
    update: (id, form, message, undo) => run(id, async () => {
      const res = await http.put(`/api/leave-types/${id}`, form);
      if (!res?.error) showToast(message || "Leave type updated.", "success", undo ? { label: "Undo", onClick: undo } : undefined);
      return res;
    }),
    // Soft delete — sets deletedAt on the backend (and enabledStatus ->
    // "Disabled" as a belt-and-suspenders measure); the record is never
    // physically removed.
    remove: (id) => run(id, async () => {
      const res = await http.del(`/api/leave-types/${id}`);
      if (!res?.error) showToast(res.message || "Leave type deleted.", "success");
      return res;
    }),
  };
}
