import { useMemo, useState } from "react";
import { Box, Chip, IconButton, Paper, Stack, Tooltip, Typography } from "@mui/material";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import TodayIcon from "@mui/icons-material/Today";
import { C } from "../theme.js";

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const STATUS_COLOR = { approved: C.green, pending: C.yellow, rejected: C.red };

function toDateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Visual month grid of who's on (or requesting) leave each day — reads
// `parsedDates` (added to GET /api/leave specifically for this view, see
// leaveController.js) rather than re-parsing the free-text `leaveDates`
// field client-side. Approved and pending both render (pending lighter/
// outlined) so the Director can spot a clash before deciding, not just
// after — archived/rejected requests never appear here.
export default function LeaveCalendarView({ requests }) {
  const today = new Date();
  const [cursor, setCursor] = useState(new Date(today.getFullYear(), today.getMonth(), 1));

  const byDate = useMemo(() => {
    const map = {};
    for (const r of requests) {
      if (r.archived || r.status === "rejected") continue;
      for (const date of r.parsedDates || []) {
        (map[date] ??= []).push(r);
      }
    }
    return map;
  }, [requests]);

  const year = cursor.getFullYear(), month = cursor.getMonth(); // month is 0-indexed here
  const firstOfMonth = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  // Monday-first grid, matching the rest of the app's Mon-Sun week convention.
  const leadingBlanks = (firstOfMonth.getDay() + 6) % 7;
  const cells = [
    ...Array.from({ length: leadingBlanks }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(year, month, i + 1)),
  ];
  const todayStr = toDateStr(today);

  return (
    <Paper variant="outlined" sx={{ borderRadius: 3, p: 2, mb: 2 }}>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", mb: 1.5 }}>
        <Typography fontWeight={700} fontSize={15}>
          {firstOfMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
        </Typography>
        <Stack direction="row" spacing={0.5}>
          <Tooltip title="Today">
            <IconButton size="small" onClick={() => setCursor(new Date(today.getFullYear(), today.getMonth(), 1))}>
              <TodayIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <IconButton size="small" onClick={() => setCursor(new Date(year, month - 1, 1))}><ChevronLeftIcon fontSize="small" /></IconButton>
          <IconButton size="small" onClick={() => setCursor(new Date(year, month + 1, 1))}><ChevronRightIcon fontSize="small" /></IconButton>
        </Stack>
      </Stack>

      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 0.75 }}>
        {WEEKDAY_LABELS.map((w) => (
          <Typography key={w} variant="caption" color="text.secondary" fontWeight={700} sx={{ textAlign: "center", pb: 0.5 }}>
            {w}
          </Typography>
        ))}
        {cells.map((date, i) => {
          if (!date) return <Box key={`blank-${i}`} />;
          const dateStr = toDateStr(date);
          const onLeave = byDate[dateStr] || [];
          const isToday = dateStr === todayStr;
          return (
            <Box
              key={dateStr}
              sx={{
                minHeight: 68, borderRadius: 2, p: 0.75,
                border: (t) => `1px solid ${isToday ? C.teal : t.palette.divider}`,
                bgcolor: isToday ? `${C.teal}0d` : "transparent",
              }}
            >
              <Typography variant="caption" fontWeight={isToday ? 800 : 600} color={isToday ? C.teal : "text.secondary"}>
                {date.getDate()}
              </Typography>
              <Stack spacing={0.25} sx={{ mt: 0.25 }}>
                {onLeave.slice(0, 3).map((r) => (
                  <Tooltip key={`${r.id}-${dateStr}`} title={`${r.fullName} — ${r.leaveType} (${r.status})`}>
                    <Chip
                      size="small" label={r.fullName.split(" ")[0]}
                      variant={r.status === "pending" ? "outlined" : "filled"}
                      sx={{
                        height: 18, fontSize: 10, fontWeight: 600, justifyContent: "flex-start",
                        bgcolor: r.status === "pending" ? "transparent" : `${STATUS_COLOR[r.status]}22`,
                        color: STATUS_COLOR[r.status] || C.muted,
                        borderColor: STATUS_COLOR[r.status] || C.muted,
                      }}
                    />
                  </Tooltip>
                ))}
                {onLeave.length > 3 && (
                  <Typography variant="caption" color="text.disabled" fontSize={10}>+{onLeave.length - 3} more</Typography>
                )}
              </Stack>
            </Box>
          );
        })}
      </Box>

      <Stack direction="row" spacing={2} sx={{ mt: 1.5 }}>
        <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
          <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: C.green }} /><Typography variant="caption">Approved</Typography>
        </Stack>
        <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
          <Box sx={{ width: 10, height: 10, borderRadius: "50%", border: `2px solid ${C.yellow}` }} /><Typography variant="caption">Pending</Typography>
        </Stack>
      </Stack>
    </Paper>
  );
}
