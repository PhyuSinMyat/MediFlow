import { useEffect, useMemo, useState } from "react";
import { ThemeProvider } from "@mui/material/styles";
import { Button } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import { useEmployeeActions } from "./useEmployeeActions.js";
import EmployeeKpis from "./EmployeeKpis.jsx";
import EmployeeFilters from "./EmployeeFilters.jsx";
import EmployeeTable from "./EmployeeTable.jsx";
import EmployeeFormDialog from "./EmployeeFormDialog.jsx";
import PatternEditorDialog from "./PatternEditorDialog.jsx";
import StatusChangeDialog from "./StatusChangeDialog.jsx";
import http from "../http.js";
import { muiTheme, C } from "../theme.js";

// Director-only Employee Database screen — a professional redesign of the
// same data the previous App.jsx-embedded EmployeesTab exposed (same
// fields, same GET/POST/PUT/DELETE /api/staff* endpoints, no backend
// change). Structured like LeaveTypeManagement.jsx: KPI row -> header ->
// search/filter toolbar -> table, mutations behind a shared busy/toast hook,
// destructive/consequential actions behind tailored dialogs instead of a
// native confirm() or a bare row of always-visible buttons.
export default function EmployeeDatabase() {
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showArchived, setShowArchived] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [formDialog, setFormDialog] = useState(null); // { mode: "add"|"edit", initial } | null
  const [patternTarget, setPatternTarget] = useState(null); // staff record | null
  const [statusAction, setStatusAction] = useState(null); // { person, targetStatus } | null

  function fetchStaff() {
    setLoading(true);
    const qs = showArchived ? "?includeArchived=true" : "";
    http.get(`/api/staff${qs}`).then((data) => { setStaffList(data); setLoading(false); }).catch(() => setLoading(false));
  }
  useEffect(fetchStaff, [showArchived]);

  const { busyId, create, update, updatePattern, updateStatus, archive } = useEmployeeActions(fetchStaff);

  const filteredStaff = useMemo(() => {
    const term = search.trim().toLowerCase();
    return staffList.filter((s) => {
      if (term) {
        const haystack = [s.id, s.name, s.phone, s.role].join(" ").toLowerCase();
        if (!haystack.includes(term)) return false;
      }
      if (statusFilter !== "all" && s.status !== statusFilter) return false;
      return true;
    });
  }, [staffList, search, statusFilter]);

  // Dialog openers
  function openAdd() { setFormDialog({ mode: "add", initial: null }); }
  function openEdit(person) { setFormDialog({ mode: "edit", initial: person }); }
  function openPattern(person) { setPatternTarget(person); }

  // Form submit (Add or Edit share one handler — the dialog itself decides
  // which fields it collects based on mode).
  async function handleFormSubmit(form) {
    const res = formDialog.mode === "edit" ? await update(formDialog.initial.id, form) : await create(form);
    if (res) setFormDialog(null);
  }

  async function handlePatternSubmit(pattern) {
    const res = await updatePattern(patternTarget.id, pattern, patternTarget.name);
    if (res) setPatternTarget(null);
  }

  // Direct, no-reason-needed transitions (Activate / Reactivate).
  function handleDirectStatus(person, status) {
    updateStatus(person.id, status, person.name);
  }
  // Moving INTO offboarding/terminated opens the reason/date dialog instead.
  function handleRequestStatus(person, targetStatus) {
    setStatusAction({ person, targetStatus });
  }
  async function handleConfirmStatus(reason, endDate) {
    const res = await updateStatus(statusAction.person.id, statusAction.targetStatus, statusAction.person.name, {
      reason, endDate: endDate || undefined,
    });
    if (res) setStatusAction(null);
  }

  function handleArchive(person) {
    if (!confirm(`Archive ${person.name}'s record? They'll be hidden from the default directory but the record itself is kept — check "Show Archived" to see it again.`)) return;
    archive(person.id, person.name);
  }

  return (
    <ThemeProvider theme={muiTheme}>
      <EmployeeKpis staffList={staffList} />

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 16, marginBottom: 16 }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, color: C.text }}>Staff Directory</div>
          <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>
            {staffList.filter((s) => !s.deletedAt).length} on record &bull; set a weekly pattern once and their schedule is sent automatically, every week
          </div>
        </div>
        <Button
          variant="contained" startIcon={<AddIcon />} onClick={openAdd}
          sx={{ background: C.indigo, "&:hover": { background: C.indigoDk } }}
        >
          Add Employee
        </Button>
      </div>

      <EmployeeFilters
        staffList={staffList} search={search} onSearchChange={setSearch}
        statusFilter={statusFilter} onStatusFilterChange={setStatusFilter}
        showArchived={showArchived} onShowArchivedChange={setShowArchived}
      />

      <EmployeeTable
        staffList={filteredStaff} loading={loading} busyId={busyId} hasAnyStaff={staffList.length > 0}
        filterKey={`${search}|${statusFilter}|${showArchived}`}
        onAdd={openAdd} onEdit={openEdit} onSetPattern={openPattern}
        onDirectStatus={handleDirectStatus} onRequestStatus={handleRequestStatus} onArchive={handleArchive}
      />

      <EmployeeFormDialog
        open={!!formDialog} mode={formDialog?.mode} initial={formDialog?.initial}
        onClose={() => setFormDialog(null)} onSubmit={handleFormSubmit} saving={busyId === "create" || busyId === formDialog?.initial?.id}
      />
      <PatternEditorDialog
        open={!!patternTarget} person={patternTarget}
        onClose={() => setPatternTarget(null)} onSubmit={handlePatternSubmit} saving={busyId === patternTarget?.id}
      />
      <StatusChangeDialog
        action={statusAction} onCancel={() => setStatusAction(null)} onConfirm={handleConfirmStatus}
        saving={busyId === statusAction?.person?.id}
      />
    </ThemeProvider>
  );
}
