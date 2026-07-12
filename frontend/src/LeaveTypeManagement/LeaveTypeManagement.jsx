import { useEffect, useState } from "react";
import { ThemeProvider } from "@mui/material/styles";
import { Button, Stack } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import http from "../http.js";
import { muiTheme } from "../theme.js";
import { useLeaveTypeActions } from "./useLeaveTypeActions.js";
import LeaveTypeTable from "./LeaveTypeTable.jsx";
import LeaveTypeFormDialog from "./LeaveTypeFormDialog.jsx";

// Director-only screen for managing the leave-type catalog staff can apply
// for — see backend/src/models/LeaveType.js for the two independent
// statuses (releaseStatus, enabledStatus) this screen edits, and the
// separate deletedAt soft-delete flag the Delete action sets.
export default function LeaveTypeManagement() {
  const [types, setTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null); // record being edited, or null for "add new"

  function fetchTypes() {
    setLoading(true);
    http.get("/api/leave-types").then((data) => { setTypes(data); setLoading(false); }).catch(() => setLoading(false));
  }
  useEffect(fetchTypes, []);

  const { busyId, create, update, remove } = useLeaveTypeActions(fetchTypes);

  async function handleSave(form) {
    const res = editing ? await update(editing.id, form) : await create(form);
    return !!res;
  }

  // One-click shortcut for the common case (Enabled -> Disabled) without
  // opening the full edit form — sends every other field unchanged.
  function handleDisable(t) {
    update(t.id, {
      name: t.name, description: t.description, maxDays: t.maxDays,
      requiresDocument: t.requiresDocument, releaseStatus: t.releaseStatus, enabledStatus: "Disabled",
    }, "Leave type disabled.");
  }

  function handleDelete(id) {
    if (!confirm("Delete this leave type? The record is kept (soft delete) — existing leave requests using it are unaffected — but staff will no longer be able to select it.")) return;
    remove(id);
  }

  return (
    <ThemeProvider theme={muiTheme}>
      <Stack direction="row" sx={{ justifyContent: "flex-end", mb: 1.5 }}>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setEditing(null); setFormOpen(true); }}>
          Add Leave Type
        </Button>
      </Stack>

      <LeaveTypeTable
        types={types} loading={loading} busyId={busyId}
        onEdit={(t) => { setEditing(t); setFormOpen(true); }}
        onDisable={handleDisable}
        onDelete={handleDelete}
      />

      <LeaveTypeFormDialog
        open={formOpen} initial={editing}
        onClose={() => { setFormOpen(false); setEditing(null); }}
        onSave={handleSave}
      />
    </ThemeProvider>
  );
}
