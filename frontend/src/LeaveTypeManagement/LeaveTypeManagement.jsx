import { forwardRef, useEffect, useImperativeHandle, useMemo, useState } from "react";
import { ThemeProvider } from "@mui/material/styles";
import { Alert } from "@mui/material";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import { useLeaveTypeActions } from "./useLeaveTypeActions.js";
import LeaveTypeKpis from "./LeaveTypeKpis.jsx";
import LeaveTypeFilters from "./LeaveTypeFilters.jsx";
import LeaveTypeActivityMenu from "./LeaveTypeActivityMenu.jsx";
import LeaveTypeTable from "./LeaveTypeTable.jsx";
import LeaveTypePolicyPage from "./LeaveTypePolicyPage.jsx";
import http from "../http.js";
import { muiTheme, C } from "../theme.js";

// Director-only screen for managing the leave-type catalog staff can apply
// for — see backend/src/models/LeaveType.js for the two independent
// statuses (releaseStatus, enabledStatus) this screen edits. Deletion is
// deliberately not exposed here — Disable is the only retirement action
// available to the Director; a leave type is never removable from this UI,
// only ever fully soft-deletable via the API directly (DELETE
// /api/leave-types/:id still exists server-side, just unused by this screen).
//
// Create/Edit is a dedicated page (LeaveTypePolicyPage), not a modal —
// swapped in via local `view` state exactly the way App.jsx's
// DashboardShell already switches its top-level tabs (`tab` state ->
// `content[tab]`). This app has no React Router anywhere, so introducing
// one just for this would be a bigger structural change than the feature
// warrants; this view-state switch is the same pattern one level down.
//
// forwardRef + useImperativeHandle exposes openAdd() so App.jsx's shared
// DashboardShell header (title + subtitle, common to every tab) can put
// the "+ Add Leave Type" button in its own top-right corner without this
// screen needing its own duplicate heading below it.
//
// This whole screen is a pure UI/UX pass — KPI counts, search, and
// filtering are all derived client-side from the same GET /api/leave-types
// response the original table used; Create/Release/Disable/Save still call
// the exact same POST/PUT /api/leave-types endpoints as before, just from
// a redesigned entry point. No new endpoint, no schema change.
const LeaveTypeManagement = forwardRef(function LeaveTypeManagement(_props, ref) {
  const [types, setTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState("list"); // "list" | "form"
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
    if (res) backToList();
    return !!res;
  }

  // One-click shortcuts for the four common lifecycle moves — each sends
  // every other field unchanged, same PUT /api/leave-types/:id the full
  // Edit page uses. Bidirectional (Release <-> Unrelease, Enable <->
  // Disable) so the table's action menu never requires opening the full
  // Edit form just to flip a status back.
  //
  // Every call also gets an Undo action on its toast: `t` is the record
  // BEFORE this change, so applyStatus(t, {}) — no overrides — reapplies
  // its original releaseStatus/enabledStatus verbatim, fully reverting a
  // one-click change without needing to reopen Edit.
  function applyStatus(t, overrides, message, undo) {
    update(t.id, {
      name: t.name, description: t.description, maxDays: t.maxDays, requiresDocument: t.requiresDocument,
      releaseStatus: t.releaseStatus, enabledStatus: t.enabledStatus, ...overrides,
    }, message, undo);
  }
  function revertStatus(t) {
    applyStatus(t, {}, "Change undone.");
  }
  function handleRelease(t) {
    applyStatus(t, { releaseStatus: "Released" }, "Leave type released to staff.", () => revertStatus(t));
  }
  function handleUnrelease(t) {
    applyStatus(t, { releaseStatus: "Draft" }, "Leave type reverted to Draft.", () => revertStatus(t));
  }
  function handleEnable(t) {
    applyStatus(t, { enabledStatus: "Enabled" }, "Leave type enabled.", () => revertStatus(t));
  }
  function handleDisable(t) {
    applyStatus(t, { enabledStatus: "Disabled" }, "Leave type disabled.", () => revertStatus(t));
  }

  function openAdd() { setEditing(null); setView("form"); }
  function openEdit(t) { setEditing(t); setView("form"); }
  function backToList() { setView("list"); setEditing(null); }

  useImperativeHandle(ref, () => ({ openAdd }));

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

  const visibleToStaffCount = types.filter((t) => t.releaseStatus === "Released" && t.enabledStatus === "Enabled").length;

  if (view === "form") {
    return (
      <ThemeProvider theme={muiTheme}>
        <LeaveTypePolicyPage initial={editing} onCancel={backToList} onSave={handleSave} />
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider theme={muiTheme}>
      <LeaveTypeKpis types={types} />

      <Alert
        severity="info" icon={<InfoOutlinedIcon sx={{ fontSize: 18 }} />}
        sx={{
          mb: 2.5, borderRadius: "10px", fontSize: 12.5, alignItems: "center",
          background: `${C.blue}0c`, border: `1px solid ${C.blue}30`, color: C.sub,
          "& .MuiAlert-icon": { color: C.blue },
        }}
      >
        <strong style={{ color: C.text }}>Staff Visibility Rule —</strong> only leave types that are both <strong>Released</strong> and <strong>Enabled</strong> will appear in staff leave applications.
      </Alert>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 16, marginBottom: 16 }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, color: C.text }}>All Leave Types</div>
          <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>{types.length} configured &bull; {visibleToStaffCount} visible to staff</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <LeaveTypeFilters types={types} search={search} onSearchChange={setSearch} filter={filter} onFilterChange={setFilter} />
          <LeaveTypeActivityMenu types={types} />
        </div>
      </div>

      <LeaveTypeTable
        types={filteredTypes} loading={loading} busyId={busyId} hasAnyTypes={types.length > 0}
        onEdit={openEdit} onAdd={openAdd}
        onRelease={handleRelease} onUnrelease={handleUnrelease}
        onEnable={handleEnable} onDisable={handleDisable}
      />
    </ThemeProvider>
  );
});

export default LeaveTypeManagement;
