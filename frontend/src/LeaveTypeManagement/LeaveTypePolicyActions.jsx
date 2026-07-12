import { Button } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import { SCard } from "../LeaveManagement/legacyUi.jsx";
import { C } from "../theme.js";

function relativeTime(iso) {
  if (!iso) return "";
  const diffSec = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "just now";
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min${diffMin === 1 ? "" : "s"} ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hr${diffHr === 1 ? "" : "s"} ago`;
  const diffDay = Math.round(diffHr / 24);
  return `${diffDay} day${diffDay === 1 ? "" : "s"} ago`;
}

// "Updated" vs "Released" vs "Disabled" is a best-effort label, not a real
// audit trail — the LeaveType model only stores updatedAt, not a change-
// reason, so this reads current status rather than what specifically
// changed. Good enough for an at-a-glance activity feed without adding any
// backend history-tracking (out of scope here).
function activityLabel(t) {
  if (t.enabledStatus === "Disabled") return "disabled";
  if (t.releaseStatus === "Released") return "released";
  return "updated";
}

export default function LeaveTypePolicyActions({ types, onAdd }) {
  const recent = types
    .slice()
    .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0))
    .slice(0, 3);

  return (
    <SCard title="Leave Policy Actions" sub="Create new leave categories or update existing workforce policies." g="linear-gradient(135deg,#6366f1,#8b5cf6)">
      <div style={{ display: "flex", gap: 24, flexWrap: "wrap", alignItems: "flex-start" }}>
        <Button variant="contained" startIcon={<AddIcon />} onClick={onAdd} sx={{ flexShrink: 0 }}>
          Add Leave Type
        </Button>

        <div style={{ flex: "1 1 260px", minWidth: 220 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: C.muted, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>
            Recent Activity
          </div>
          {recent.length === 0 ? (
            <div style={{ fontSize: 12.5, color: C.muted }}>No leave types yet.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {recent.map((t) => (
                <div key={t.id} style={{ fontSize: 12.5, color: C.sub, display: "flex", gap: 6 }}>
                  <span style={{ fontWeight: 700, color: C.text }}>{t.name}</span>
                  <span>{activityLabel(t)}</span>
                  <span style={{ color: C.muted }}>· {relativeTime(t.updatedAt)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </SCard>
  );
}
