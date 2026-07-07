import { useEffect, useState } from "react";
import http from "../http.js";

// Shared by SmartRecommendations and ReplacementCandidates (both render the
// same ranked list at different levels of detail) so the drawer only ever
// fetches GET /:id/recommendations once per conflict, not twice.
export function useConflictRecommendations(conflictId) {
  const [candidates, setCandidates] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!conflictId) return;
    setLoading(true);
    http.get(`/api/conflicts/${conflictId}/recommendations`).then((res) => {
      setCandidates(Array.isArray(res) ? res : []);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [conflictId]);

  return { candidates: candidates || [], loading };
}
