import { SCard, Badge, TH, TD, G } from "../LeaveManagement/legacyUi.jsx";
import { C } from "../theme.js";

// Admin table for the leave-type catalog — columns match the requested
// layout: Leave Type | Days | Document | Release | Availability | Actions.
// Release/Availability are plain read-only badges here; the only way to
// change them is the full Edit form (matches Release Status/Availability
// being edit-form fields, not inline table toggles) or the one-click
// "Disable" shortcut for the common case.
export default function LeaveTypeTable({ types, loading, busyId, onEdit, onDisable, onDelete }) {
  return (
    <SCard title="🏷 Leave Types" sub="Configure which leave types staff can apply for, and how many days each allows per year" g={G.indigo}>
      {loading ? (
        <div style={{ textAlign: "center", padding: "32px 0", color: C.muted, fontSize: 13 }}>Loading...</div>
      ) : types.length === 0 ? (
        <div style={{ textAlign: "center", padding: "32px 0", color: C.muted, fontSize: 13 }}>No leave types yet — click "Add Leave Type" to create one.</div>
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead><tr>{["Leave Type", "Days", "Document", "Release", "Availability", "Actions"].map((h) => <th key={h} style={TH}>{h}</th>)}</tr></thead>
          <tbody>
            {types.map((t) => (
              <tr key={t.id} style={t.enabledStatus === "Disabled" ? { opacity: 0.6 } : undefined}>
                <td style={{ ...TD, fontWeight: 700, color: C.text }}>
                  {t.name}
                  {t.description && <div style={{ fontSize: 11, color: C.muted, fontWeight: 400, marginTop: 2 }}>{t.description}</div>}
                </td>
                <td style={TD}>{t.maxDays == null ? "Unlimited" : `${t.maxDays} days`}</td>
                <td style={TD}>{t.requiresDocument ? "Required" : "Not required"}</td>
                <td style={TD}><Badge label={t.releaseStatus} color={t.releaseStatus === "Released" ? C.green : C.orange} /></td>
                <td style={TD}><Badge label={t.enabledStatus} color={t.enabledStatus === "Enabled" ? C.green : C.muted} /></td>
                <td style={TD}>
                  <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                    <button onClick={() => onEdit(t)} disabled={busyId === t.id} style={{ padding: "5px 12px", borderRadius: 6, background: C.cardDeep, border: `1px solid ${C.border}`, color: C.text, fontSize: 11, fontWeight: 600, cursor: "pointer" }}>Edit</button>
                    {t.enabledStatus === "Enabled" && (
                      <button onClick={() => onDisable(t)} disabled={busyId === t.id} style={{ padding: "5px 12px", borderRadius: 6, background: C.orange + "18", border: `1px solid ${C.orange}`, color: C.orange, fontSize: 11, fontWeight: 600, cursor: "pointer" }}>Disable</button>
                    )}
                    <button onClick={() => onDelete(t.id)} disabled={busyId === t.id} style={{ padding: "5px 12px", borderRadius: 6, background: C.red + "18", border: `1px solid ${C.red}`, color: C.red, fontSize: 11, fontWeight: 600, cursor: "pointer" }}>Delete</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </SCard>
  );
}
