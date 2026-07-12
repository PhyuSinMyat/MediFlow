import { useState } from "react";
import { IconButton, Popover } from "@mui/material";
import HistoryIcon from "@mui/icons-material/History";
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

const ACTIVITY_ICONS = {
  released: <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2 8.5l4 4 8-9"/></svg>,
  disabled: <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="8" cy="8" r="6"/><path d="M4 4l8 8"/></svg>,
  updated:  <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2 8a6 6 0 0 1 10.2-4.3M14 8a6 6 0 0 1-10.2 4.3"/><path d="M12 1.5v2.5h-2.5M4 14.5V12h2.5"/></svg>,
};
const ACTIVITY_COLOR = { released: C.green, disabled: C.muted, updated: C.indigo };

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

// Compact replacement for the old standalone "Recent Activity" card — a
// small icon button in the toolbar that opens a popover, so the history
// is still one click away without permanently occupying page space.
export default function LeaveTypeActivityMenu({ types }) {
  const [anchorEl, setAnchorEl] = useState(null);
  const recent = types
    .slice()
    .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0))
    .slice(0, 5);

  return (
    <>
      <IconButton
        size="small" onClick={(e) => setAnchorEl(e.currentTarget)}
        sx={{ border: `1px solid ${C.border}`, borderRadius: "8px", width: 36, height: 36, background: C.card }}
      >
        <HistoryIcon sx={{ fontSize: 18, color: C.sub }} />
      </IconButton>
      <Popover
        anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{ paper: { sx: { borderRadius: "10px", boxShadow: "0 10px 28px rgba(17,24,39,0.14)" } } }}
      >
        <div style={{ padding: "14px 16px", minWidth: 260, maxWidth: 320 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: C.muted, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>
            Recent Activity
          </div>
          {recent.length === 0 ? (
            <div style={{ fontSize: 12.5, color: C.muted }}>No leave types yet.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              {recent.map((t) => {
                const kind = activityLabel(t);
                const color = ACTIVITY_COLOR[kind];
                return (
                  <div key={t.id} style={{ fontSize: 12.5, color: C.sub, display: "flex", gap: 8, alignItems: "center", padding: "5px 4px" }}>
                    <span style={{ width: 20, height: 20, borderRadius: "50%", background: `${color}18`, color, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      {ACTIVITY_ICONS[kind]}
                    </span>
                    <span style={{ fontWeight: 700, color: C.text, flexShrink: 0 }}>{t.name}</span>
                    <span>{kind}</span>
                    <span style={{ color: C.muted, marginLeft: "auto", flexShrink: 0 }}>{relativeTime(t.updatedAt)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Popover>
    </>
  );
}
