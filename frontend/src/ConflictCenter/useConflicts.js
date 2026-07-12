import { useCallback, useEffect, useState } from "react";
import http from "../http.js";
import { socket } from "../App.jsx";

// Central data source for the Conflict Intelligence Center — the enriched
// conflict list (GET /api/conflicts, now carrying staffType/priorityRank/
// insight), the KPI tiles (GET /api/conflicts/kpis), and the dashboard
// summary (GET /api/dashboard/summary), reused as-is for the Operational
// Readiness Panel and Command Center board rather than recomputed here.
// Refetches on the same "conflicts:updated"/"schedule:updated" socket
// events the rest of the app already relies on for live refresh.
export function useConflicts() {
  const [conflicts, setConflicts] = useState([]);
  const [kpis, setKpis] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);

  // Returns the in-flight promise (not just fire-and-forget) so callers that
  // need the refresh to have actually landed before doing anything else —
  // e.g. ResolveAllDialog awaiting this between each resolution so the
  // Readiness Score updates in strict order, never racing an earlier
  // request that happens to resolve later and overwrite fresher state.
  const fetchAll = useCallback(() => {
    setLoading(true);
    return Promise.all([
      http.get("/api/conflicts"),
      http.get("/api/conflicts/kpis"),
      http.get("/api/dashboard/summary"),
    ]).then(([c, k, d]) => {
      if (!c?.error) setConflicts(c);
      if (!k?.error) setKpis(k);
      if (!d?.error) setDashboard(d);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  useEffect(() => {
    socket.on("conflicts:updated", fetchAll);
    socket.on("schedule:updated", fetchAll);
    return () => {
      socket.off("conflicts:updated", fetchAll);
      socket.off("schedule:updated", fetchAll);
    };
  }, [fetchAll]);

  return { conflicts, kpis, dashboard, loading, refetch: fetchAll };
}
