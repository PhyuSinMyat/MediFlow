import { useEffect, useState } from "react";
import {
  Alert, Box, Button, InputAdornment, Stack, Switch, TextField, Typography,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import CheckIcon from "@mui/icons-material/Check";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import EventNoteIcon from "@mui/icons-material/EventNote";
import TuneIcon from "@mui/icons-material/Tune";
import PreviewIcon from "@mui/icons-material/Preview";
import FactCheckIcon from "@mui/icons-material/FactCheck";
import { SCard, G } from "../LeaveManagement/legacyUi.jsx";
import { StatusPill } from "./LeaveTypeTable.jsx";
import { C } from "../theme.js";

const EMPTY = { name: "", description: "", maxDays: "", requiresDocument: false, releaseStatus: "Draft", enabledStatus: "Enabled" };

function SectionHeader({ icon, title }) {
  return (
    <Stack direction="row" spacing={1.2} sx={{ alignItems: "center", mb: 2 }}>
      <Box sx={{ width: 28, height: 28, borderRadius: "8px", background: `${C.indigo}18`, color: C.indigo, display: "flex", alignItems: "center", justifyContent: "center" }}>
        {icon}
      </Box>
      <Typography sx={{ fontSize: 13.5, fontWeight: 700, color: C.text }}>{title}</Typography>
    </Stack>
  );
}

// Two-option "choice card" picker — used for Leave Allowance (fixed vs.
// unlimited), Release Status, and Availability, so every either/or
// decision on this page shares one consistent, scannable pattern instead
// of mixing dropdowns/checkboxes/radios.
function ChoiceOption({ selected, color, label, description, onClick }) {
  return (
    <Box
      onClick={onClick}
      sx={{
        flex: 1, cursor: "pointer", borderRadius: "10px", padding: "12px 14px",
        border: `1.5px solid ${selected ? color : C.border}`,
        background: selected ? `${color}0c` : C.card,
        transition: "border-color 0.15s ease, background 0.15s ease",
      }}
    >
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 0.5 }}>
        <Box sx={{ width: 8, height: 8, borderRadius: "50%", background: selected ? color : C.border, flexShrink: 0 }} />
        <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: selected ? color : C.text }}>{label}</Typography>
      </Stack>
      <Typography sx={{ fontSize: 11, color: C.muted, lineHeight: 1.5 }}>{description}</Typography>
    </Box>
  );
}

function SummaryRow({ label, value }) {
  return (
    <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center", py: 1, borderBottom: `1px solid ${C.border}`, "&:last-of-type": { borderBottom: "none" } }}>
      <Typography sx={{ fontSize: 12, color: C.muted }}>{label}</Typography>
      <Box sx={{ fontSize: 12.5, fontWeight: 700, color: C.text }}>{value}</Box>
    </Stack>
  );
}

// A Draft or Disabled leave type saves fine, but a Director might not
// realize staff won't actually see/select it yet — this surfaces that
// plainly before they commit, instead of only being implied by the pill
// colours.
function accessWarning(releaseStatus, enabledStatus) {
  if (releaseStatus === "Draft") return "This leave type will be saved but hidden from staff until released.";
  if (enabledStatus === "Disabled") return "This leave type is visible but unavailable for new requests while disabled.";
  return null;
}

// Dedicated Create/Edit page for the Leave Type catalog — replaces the
// earlier modal dialog. Same open/initial/onCancel/onSave(form)=>
// Promise<boolean> contract as the dialog it replaces, and the exact same
// request body shape (name, description, maxDays, requiresDocument,
// releaseStatus, enabledStatus); only the presentation moved from a Dialog
// to a full page rendered in place of the list view by
// LeaveTypeManagement.jsx's local view state (no React Router — this app
// has none, and switches its top-level tabs the same way).
export default function LeaveTypePolicyPage({ initial, onCancel, onSave }) {
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [unlimited, setUnlimited] = useState(false);
  const isEdit = !!initial;

  useEffect(() => {
    setForm(initial ? {
      name: initial.name,
      description: initial.description || "",
      maxDays: initial.maxDays ?? "",
      requiresDocument: initial.requiresDocument,
      releaseStatus: initial.releaseStatus,
      enabledStatus: initial.enabledStatus,
    } : EMPTY);
    setUnlimited(initial ? initial.maxDays == null : false);
  }, [initial]);

  async function submit() {
    setSaving(true);
    const body = {
      name: form.name.trim(),
      description: form.description.trim(),
      maxDays: unlimited || form.maxDays === "" ? null : Number(form.maxDays),
      requiresDocument: form.requiresDocument,
      releaseStatus: form.releaseStatus,
      enabledStatus: form.enabledStatus,
    };
    const ok = await onSave(body);
    setSaving(false);
  }

  const formComplete = form.name.trim().length > 0;
  const available = form.releaseStatus === "Released" && form.enabledStatus === "Enabled";
  const previewHelp = available
    ? "Staff can select this leave type when applying."
    : form.releaseStatus === "Draft"
    ? "Only visible to administrators until released."
    : "Visible, but staff can't select it while disabled.";
  const warning = accessWarning(form.releaseStatus, form.enabledStatus);

  return (
    <Box>
      <Button startIcon={<ArrowBackIcon />} onClick={onCancel} sx={{ mb: 2, color: C.indigo, fontWeight: 700, pl: 0, "&:hover": { background: "transparent", textDecoration: "underline" } }}>
        Back to Leave Types
      </Button>

      <Typography sx={{ fontSize: 22, fontWeight: 800, color: C.text, mb: 0.5 }}>
        {isEdit ? "Edit Leave Type" : "Create Leave Type"}
      </Typography>
      <Typography sx={{ fontSize: 13, color: C.muted, mb: 2.5, lineHeight: 1.6 }}>
        {isEdit
          ? "Update leave type information and rules."
          : "Create a new leave type and define its rules."}
      </Typography>

      <Box sx={{ display: "flex", gap: "20px", alignItems: "flex-start", flexWrap: "wrap" }}>
        {/* LEFT — configuration form */}
        <Box sx={{ flex: "1 1 560px", minWidth: 0, display: "flex", flexDirection: "column", gap: "20px" }}>
          <SCard g={G.indigo}>
            <SectionHeader icon={<InfoOutlinedIcon sx={{ fontSize: 16 }} />} title="Basic Information" />
            <Stack spacing={2}>
              <TextField
                label="Leave Type Name" value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                size="small" fullWidth placeholder="e.g. Training Leave"
                helperText="Displayed to staff during leave application."
              />
              <TextField
                label="Description (optional)" value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                size="small" fullWidth multiline rows={2} placeholder="e.g. Professional development leave"
                helperText="Optional explanation of this leave type."
              />
            </Stack>
          </SCard>

          <SCard g={G.indigo}>
            <SectionHeader icon={<EventNoteIcon sx={{ fontSize: 16 }} />} title="Leave Rules" />
            <Stack spacing={2.5}>
              <div>
                <Typography sx={{ fontSize: 11.5, fontWeight: 700, color: C.sub, mb: 1 }}>Leave Allowance</Typography>
                <Stack direction="row" spacing={1.5} sx={{ mb: unlimited ? 0 : 1.5 }}>
                  <ChoiceOption
                    selected={!unlimited} color={C.indigo}
                    label="Fixed number of days" description="Set a specific annual day allowance."
                    onClick={() => setUnlimited(false)}
                  />
                  <ChoiceOption
                    selected={unlimited} color={C.teal}
                    label="Unlimited leave" description="No annual cap on this leave type."
                    onClick={() => { setUnlimited(true); setForm((f) => ({ ...f, maxDays: "" })); }}
                  />
                </Stack>
                {!unlimited && (
                  <TextField
                    label="Maximum Days" type="number" value={form.maxDays}
                    onChange={(e) => setForm((f) => ({ ...f, maxDays: e.target.value }))}
                    size="small" fullWidth placeholder="e.g. 14"
                    slotProps={{ input: { endAdornment: <InputAdornment position="end">days / year</InputAdornment> } }}
                  />
                )}
              </div>

              <Box sx={{ border: `1px solid ${C.border}`, borderRadius: "10px", p: "10px 14px" }}>
                <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: C.text }}>Supporting Document Required</Typography>
                    <Typography sx={{ fontSize: 11.5, color: C.muted }}>
                      {form.requiresDocument ? "Staff must upload supporting documents when applying." : "No attachment required."}
                    </Typography>
                  </div>
                  <Switch
                    checked={form.requiresDocument}
                    onChange={(e) => setForm((f) => ({ ...f, requiresDocument: e.target.checked }))}
                  />
                </Stack>
              </Box>
            </Stack>
          </SCard>

          <SCard g={G.indigo}>
            <SectionHeader icon={<TuneIcon sx={{ fontSize: 16 }} />} title="Visibility & Availability" />
            <Stack spacing={2.5}>
              <div>
                <Typography sx={{ fontSize: 11.5, fontWeight: 700, color: C.sub, mb: 1 }}>Release Status</Typography>
                <Stack direction="row" spacing={1.5}>
                  <ChoiceOption
                    selected={form.releaseStatus === "Draft"} color={C.orange}
                    label="Draft" description="Only administrators can view this leave type."
                    onClick={() => setForm((f) => ({ ...f, releaseStatus: "Draft" }))}
                  />
                  <ChoiceOption
                    selected={form.releaseStatus === "Released"} color={C.green}
                    label="Released" description="Visible to staff when applying leave."
                    onClick={() => setForm((f) => ({ ...f, releaseStatus: "Released" }))}
                  />
                </Stack>
              </div>

              <div>
                <Typography sx={{ fontSize: 11.5, fontWeight: 700, color: C.sub, mb: 1 }}>Availability</Typography>
                <Stack direction="row" spacing={1.5}>
                  <ChoiceOption
                    selected={form.enabledStatus === "Enabled"} color={C.green}
                    label="Enabled" description="Available for new requests."
                    onClick={() => setForm((f) => ({ ...f, enabledStatus: "Enabled" }))}
                  />
                  <ChoiceOption
                    selected={form.enabledStatus === "Disabled"} color={C.muted}
                    label="Disabled" description="Hidden from staff but historical data remains."
                    onClick={() => setForm((f) => ({ ...f, enabledStatus: "Disabled" }))}
                  />
                </Stack>
              </div>
            </Stack>
          </SCard>

          <SCard g={G.indigo}>
            <SectionHeader icon={<FactCheckIcon sx={{ fontSize: 16 }} />} title="Leave Type Summary" />
            <Stack spacing={0}>
              <SummaryRow label="Leave Type" value={form.name.trim() || "Untitled Leave Type"} />
              <SummaryRow label="Allowance" value={unlimited ? "Unlimited" : `${form.maxDays || 0} days/year`} />
              <SummaryRow label="Document Requirement" value={form.requiresDocument ? "Required" : "Not required"} />
              <SummaryRow label="Visibility" value={<StatusPill label={form.releaseStatus} color={form.releaseStatus === "Released" ? C.green : C.orange} />} />
              <SummaryRow label="Availability" value={<StatusPill label={form.enabledStatus} color={form.enabledStatus === "Enabled" ? C.green : C.muted} />} />
            </Stack>

            {warning && (
              <Alert severity="warning" sx={{ mt: 2, borderRadius: "8px", fontSize: 12 }}>
                {warning}
              </Alert>
            )}
          </SCard>
        </Box>

        {/* RIGHT — live preview + actions, sticky so both stay visible while
            the left column scrolls (the page itself scrolls; there's no
            modal-imposed max-height to keep them in view without this). */}
        <Box sx={{ flex: "0 0 300px", minWidth: 260, position: "sticky", top: 20, display: "flex", flexDirection: "column", gap: "20px" }}>
          <SCard g={G.indigo}>
            <SectionHeader icon={<PreviewIcon sx={{ fontSize: 16 }} />} title="Staff View Preview" />
            <Box sx={{ background: C.cardDeep, border: `1px solid ${C.border}`, borderRadius: "10px", p: "16px" }}>
              {formComplete ? (
                <Stack spacing={1.4}>
                  <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "flex-start" }}>
                    <Typography sx={{ fontSize: 11.5, color: C.muted, flexShrink: 0 }}>Leave Type</Typography>
                    <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: C.text, textAlign: "right", wordBreak: "break-word" }}>
                      {form.name.trim()}
                    </Typography>
                  </Stack>
                  <Stack direction="row" sx={{ justifyContent: "space-between" }}>
                    <Typography sx={{ fontSize: 11.5, color: C.muted }}>Allowance</Typography>
                    <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: C.text }}>{unlimited ? "Unlimited" : `${form.maxDays || 0} days/year`}</Typography>
                  </Stack>
                  <Stack direction="row" sx={{ justifyContent: "space-between" }}>
                    <Typography sx={{ fontSize: 11.5, color: C.muted }}>Document Requirement</Typography>
                    <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: C.text }}>{form.requiresDocument ? "Required" : "Not required"}</Typography>
                  </Stack>
                  <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
                    <Typography sx={{ fontSize: 11.5, color: C.muted }}>Release Status</Typography>
                    <StatusPill label={form.releaseStatus} color={form.releaseStatus === "Released" ? C.green : C.orange} />
                  </Stack>
                  <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
                    <Typography sx={{ fontSize: 11.5, color: C.muted }}>Availability</Typography>
                    <StatusPill label={form.enabledStatus} color={form.enabledStatus === "Enabled" ? C.green : C.muted} />
                  </Stack>
                </Stack>
              ) : (
                <Stack spacing={0.75} sx={{ textAlign: "center", py: 1.5 }}>
                  <Typography sx={{ fontSize: 13.5, fontWeight: 800, color: C.text }}>New Leave Type</Typography>
                  <Typography sx={{ fontSize: 11.5, color: C.muted, lineHeight: 1.5 }}>
                    Complete the form to preview what staff will see.
                  </Typography>
                </Stack>
              )}
            </Box>

            {formComplete && (
              <Typography sx={{ fontSize: 11, color: C.muted, mt: 1.5, lineHeight: 1.5 }}>
                {previewHelp}
              </Typography>
            )}
          </SCard>

          {/* Only two actions here, deliberately — no "Save Draft": Draft is
              already a Release Status choice above, not a separate
              save-state, so a third button would conflate the two. */}
          <SCard g={G.indigo}>
            <SectionHeader icon={<CheckIcon sx={{ fontSize: 16 }} />} title="Leave Type Actions" />
            <Stack spacing={1.25}>
              <Button
                fullWidth variant="contained" onClick={submit} disabled={!formComplete || saving}
                startIcon={<CheckIcon sx={{ fontSize: 17 }} />}
                sx={{
                  background: C.indigo, color: "#ffffff", borderRadius: "8px", fontWeight: 700, py: 1.15, fontSize: 13.5,
                  boxShadow: "0 4px 14px rgba(99,102,241,0.35)",
                  "&:hover": { background: C.indigoDk, boxShadow: "0 6px 18px rgba(99,102,241,0.45)" },
                  "&.Mui-disabled": { background: `${C.indigo}22`, color: `${C.indigo}99`, boxShadow: "none" },
                }}
              >
                {isEdit ? "Save Changes" : "Create Leave Type"}
              </Button>
              <Button
                fullWidth onClick={onCancel}
                sx={{ color: C.sub, fontWeight: 600, borderRadius: "8px", "&:hover": { background: C.cardDeep } }}
              >
                Cancel
              </Button>
            </Stack>
          </SCard>
        </Box>
      </Box>
    </Box>
  );
}
