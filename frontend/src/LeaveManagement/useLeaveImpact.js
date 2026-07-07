import { useCallback, useEffect, useState } from "react";
import http from "../http.js";
import { socket } from "../App.jsx";

// Fetches the Leave Decision Support enrichment payload for one leave
// request (GET /api/leave/:id/impact) while the drawer showing it is open,
// and refetches whenever the underlying data could have changed elsewhere
// (another leave decided, the schedule regenerated/edited, a conflict
// resolved) — same real-time convention the rest of the app already uses
// (see LeaveTab/ConflictsTab's socket.on("...:updated", ...) subscriptions).
export function useLeaveImpact(leaveId, { open }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchImpact = useCallback(() => {
    if (!leaveId) return;
    setLoading(true);
    http.get(`/api/leave/${leaveId}/impact`).then((res) => {
      if (res?.error) { setError(res.error); setData(null); }
      else { setError(null); setData(res); }
      setLoading(false);
    });
  }, [leaveId]);

  useEffect(() => {
    if (!open || !leaveId) return;
    fetchImpact();
  }, [open, leaveId, fetchImpact]);

  useEffect(() => {
    if (!open) return;
    const refresh = () => fetchImpact();
    socket.on("leave:updated", refresh);
    socket.on("schedule:updated", refresh);
    socket.on("conflicts:updated", refresh);
    return () => {
      socket.off("leave:updated", refresh);
      socket.off("schedule:updated", refresh);
      socket.off("conflicts:updated", refresh);
    };
  }, [open, fetchImpact]);

  return { data, loading, error, refetch: fetchImpact };
}
