import { useEffect, useMemo, useState } from "react";
import { ThemeProvider } from "@mui/material/styles";
import { useLeaveTypeActions } from "./useLeaveTypeActions.js";
import LeaveTypeKpis from "./LeaveTypeKpis.jsx";
import LeaveTypePolicyActions from "./LeaveTypePolicyActions.jsx";
import LeaveTypeFilters from "./LeaveTypeFilters.jsx";
import LeaveTypeTable from "./LeaveTypeTable.jsx";
import LeaveTypeFormDialog from "./LeaveTypeFormDialog.jsx";
import http from "../http.js";
import { muiTheme } from "../theme.js";

// Director-only screen for managing the leave-type catalog staff can apply
// for — see backend/src/models/LeaveType.js for the two independent
// statuses (releaseStatus, enabledStatus) this screen edits. Deletion is
// deliberately not exposed here — Disable is the only retirement action
// available to the Director; a leave type is never removable from this UI,
// only ever fully soft-deletable via the API directly (DELETE
// /api/leave-types/:id still exists server-side, just unused by this screen).
//
// This is a pure UI/UX pass — KPI counts, search, and filtering are all
// derived client-side from the same GET /api/leave-types response the old
// table already used; Release/Disable still call the exact same PUT
// endpoint as before, just from a redesigned entry point. No new endpoint,
// no schema change.
export default function LeaveTypeManagement() {
  const [types, setTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null); // record being edited, or null for "add new"
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  function fetchTypes() {
    setLoading(true);
    http.get("/api/leave-types").then((data) => { setTypes(data); setLoading(false); }).catch(() => setLoading(false));
  }
  useEffect(fetchTypes, []);

  const { busyId, create, update } = useLeaveTypeActions(fetchTypes);

  async function handleSave(form) {
    const res = editing ? await update(editing.id, form) : await create(form);
    return !!res;
  }

  // One-click shortcuts for the two common lifecycle moves — both send
  // every other field unchanged, same PUT /api/leave-types/:id the full
  // Edit form uses.
  function handleRelease(t) {
    update(t.id, {
      name: t.name, description: t.description, maxDays: t.maxDays,
      requiresDocument: t.requiresDocument, releaseStatus: "Released", enabledStatus: t.enabledStatus,
    }, "Leave type released to staff.");
  }
  function handleDisable(t) {
    update(t.id, {
      name: t.name, description: t.description, maxDays: t.maxDays,
      requiresDocument: t.requiresDocument, releaseStatus: t.releaseStatus, enabledStatus: "Disabled",
    }, "Leave type disabled.");
  }

  function openAdd() { setEditing(null); setFormOpen(true); }

  const filteredTypes = useMemo(() => {
    const term = search.trim().toLowerCase();
    return types.filter((t) => {
      if (term && !t.name.toLowerCase().includes(term) && !(t.description || "").toLowerCase().includes(term)) return false;
      if (filter === "released" && t.releaseStatus !== "Released") return false;
      if (filter === "draft" && t.releaseStatus !== "Draft") return false;
      if (filter === "disabled" && t.enabledStatus !== "Disabled") return false;
      return true;
    });
  }, [types, search, filter]);

  return (
    <ThemeProvider theme={muiTheme}>
      <LeaveTypeKpis types={types} />

      <LeaveTypePolicyActions types={types} onAdd={openAdd} />

      <LeaveTypeFilters search={search} onSearchChange={setSearch} filter={filter} onFilterChange={setFilter} />

      <LeaveTypeTable
        types={filteredTypes} loading={loading} busyId={busyId}
        onEdit={(t) => { setEditing(t); setFormOpen(true); }}
        onRelease={handleRelease}
        onDisable={handleDisable}
      />

      <LeaveTypeFormDialog
        open={formOpen} initial={editing}
        onClose={() => { setFormOpen(false); setEditing(null); }}
        onSave={handleSave}
      />
    </ThemeProvider>
  );
}
