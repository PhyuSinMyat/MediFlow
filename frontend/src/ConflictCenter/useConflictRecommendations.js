import { useEffect, useState } from "react";
import http from "../http.js";

// Fetches the ranked candidate list once per conflict for SmartRecommendations.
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
