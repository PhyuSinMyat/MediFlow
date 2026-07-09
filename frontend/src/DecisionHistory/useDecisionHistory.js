import { useCallback, useEffect, useState } from "react";
import http from "../http.js";

// Central data source for the Enterprise Decision History drawer — one
// cross-module feed (GET /api/decisions), refetched whenever the filters
// change. Only non-"all"/non-empty filters are sent, so an unfiltered view
// is a plain unfiltered query rather than five empty-string params.
//
// `open` is required, not cosmetic: the drawer component is mounted once by
// its parent (ConflictCenter/LeaveManagement) and just toggled visible, so
// without refetching on every open→true transition this would keep showing
// whatever was true at first mount — stale by the time a Director reopens
// it after resolving something new.
export function useDecisionHistory(filters, open) {
  const [decisions, setDecisions] = useState([]);
  const [loading, setLoading] = useState(true);

  const { type, dateFrom, dateTo, employee, staffType, status } = filters;

  const fetchAll = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (type && type !== "all") params.set("type", type);
    if (staffType && staffType !== "all") params.set("staffType", staffType);
    if (status && status !== "all") params.set("status", status);
    if (employee?.trim()) params.set("employee", employee.trim());
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);

    http.get(`/api/decisions?${params.toString()}`).then((res) => {
      setDecisions(Array.isArray(res) ? res : []);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [type, dateFrom, dateTo, employee, staffType, status]);

  useEffect(() => { if (open) fetchAll(); }, [fetchAll, open]);

  return { decisions, loading, refetch: fetchAll };
}
