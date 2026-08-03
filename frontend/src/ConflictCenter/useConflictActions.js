import { useState } from "react";
import http from "../http.js";
import { showToast } from "../toast.js";

// Every mutating action the Conflict Intelligence Center can take — all of
// them call endpoints that already exist and already drive the real
// detection/resolution side effects (schedule mutation, ConflictHistory
// logging, rescan). Nothing here reimplements that logic; this is just a
// shared busy/toast wrapper so every component (table row, drawer Quick
// Actions, Command Center "Resolve All") doesn't hand-roll its own.
export function useConflictActions(onDone) {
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
    scan: (year, month) => run("scan", async () => {
      const res = await http.post("/api/conflicts/scan", { year, month });
      if (!res?.error) showToast(res.message, "success");
      return res;
    }),
    // `date` (optional) — which of an Overtime Breach's several worked days
    // to reassign, when the Director picked a specific one instead of the
    // default latest day. Every other conflict type/action just ignores it
    // server-side.
    resolve: (id, action, staffId, date) => run(id, async () => {
      const res = await http.post(`/api/conflicts/${id}/resolve`, { action, staffId, date });
      if (!res?.error) showToast(res.message || "Conflict resolved.", "success");
      return res;
    }),
    reopen: (id) => run(id, async () => {
      const res = await http.put(`/api/conflicts/${id}`, { status: "open" });
      if (!res?.error) showToast("Conflict reopened.", "success");
      return res;
    }),
    remove: (id) => run(id, async () => {
      const res = await http.del(`/api/conflicts/${id}`);
      if (!res?.error) showToast(res.message || "Conflict deleted.", "success");
      return res;
    }),
    create: (record) => run("create", async () => {
      const res = await http.post("/api/conflicts", record);
      if (!res?.error) showToast("Conflict logged.", "success");
      return res;
    }),
  };
}
