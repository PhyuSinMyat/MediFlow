import { useCallback, useEffect, useState } from "react";
import http from "../http.js";

// Central data source for the Enterprise Decision History drawer — one
// cross-module feed (GET /api/decisions), refetched whenever the filters or
// page change. Only non-"all"/non-empty filters are sent, so an unfiltered
// view is a plain unfiltered query rather than five empty-string params.
//
// `open` is required, not cosmetic: the drawer component is mounted once by
// its parent (ConflictCenter/LeaveManagement) and just toggled visible, so
// without refetching on every open→true transition this would keep showing
// whatever was true at first mount — stale by the time a Director reopens
// it after resolving something new.
//
// This is the one list in the app with real server-side pagination — the
// DecisionLog is append-only and cross-module, so unlike Leave/Conflict it
// has no natural bound (see decisionController.list).
const DEFAULT_PAGE_SIZE = 25;

export function useDecisionHistory(filters, open) {
  const [decisions, setDecisions] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0); // 0-indexed, matches MUI TablePagination
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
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
    params.set("page", String(page + 1));
    params.set("pageSize", String(pageSize));

    http.get(`/api/decisions?${params.toString()}`).then((res) => {
      setDecisions(Array.isArray(res?.data) ? res.data : []);
      setTotal(Number(res?.total) || 0);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [type, dateFrom, dateTo, employee, staffType, status, page, pageSize]);

  // Any filter change should jump back to page 0 — staying on, say, page 3
  // of a now-narrower result set would show an empty page.
  useEffect(() => { setPage(0); }, [type, dateFrom, dateTo, employee, staffType, status]);

  useEffect(() => { if (open) fetchAll(); }, [fetchAll, open]);

  return {
    decisions, total, loading, refetch: fetchAll,
    page, pageSize, setPage, setPageSize,
  };
}
