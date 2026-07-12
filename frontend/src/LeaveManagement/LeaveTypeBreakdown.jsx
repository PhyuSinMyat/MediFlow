import { useMemo } from "react";
import { Box, Card, CardContent, Stack, Typography } from "@mui/material";
import PieChartIcon from "@mui/icons-material/PieChart";
import { C } from "../theme.js";

// Cyclic palette (no fixed leaveType->color map exists anywhere in the app,
// since LEAVE_TYPES is defined server-side in utils/leaveFieldRules.js) —
// stable per render since Object.entries preserves insertion order and the
// counts are recomputed fresh each time, not because of any hardcoded order.
const PALETTE = [C.teal, C.indigo, C.orange, C.purple, C.red, C.blue];

// Leave Type Breakdown — a simple horizontal-bar analytics widget over
// requests already fetched by the parent (no new endpoint), counting
// approved + pending (excluding rejected/archived — those aren't real
// current leave). Purely a different lens on the same data
// LeaveRequestTable/LeaveCalendarView already render.
export default function LeaveTypeBreakdown({ requests }) {
  const counts = useMemo(() => {
    const byType = {};
    for (const r of requests) {
      if (r.archived || r.status === "rejected") continue;
      byType[r.leaveType] = (byType[r.leaveType] || 0) + 1;
    }
    return Object.entries(byType).sort((a, b) => b[1] - a[1]);
  }, [requests]);

  const total = counts.reduce((sum, [, n]) => sum + n, 0);
  if (total === 0) return null;

  return (
    <Card variant="outlined" sx={{ borderRadius: 3, mb: 2 }}>
      <CardContent>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 1.5 }}>
          <PieChartIcon fontSize="small" sx={{ color: C.teal }} />
          <Typography fontWeight={700} fontSize={14}>Leave Type Breakdown</Typography>
          <Typography variant="caption" color="text.secondary">({total} active request{total === 1 ? "" : "s"})</Typography>
        </Stack>

        <Stack spacing={1.25}>
          {counts.map(([type, count], i) => {
            const pct = Math.round((count / total) * 100);
            const color = PALETTE[i % PALETTE.length];
            return (
              <Box key={type}>
                <Stack direction="row" sx={{ justifyContent: "space-between", mb: 0.4 }}>
                  <Typography variant="body2" fontWeight={600}>{type}</Typography>
                  <Typography variant="caption" color="text.secondary">{count} · {pct}%</Typography>
                </Stack>
                <Box sx={{ height: 8, borderRadius: 4, bgcolor: `${color}1a`, overflow: "hidden" }}>
                  <Box sx={{ height: "100%", width: `${pct}%`, bgcolor: color, borderRadius: 4, transition: "width 0.4s ease" }} />
                </Box>
              </Box>
            );
          })}
        </Stack>
      </CardContent>
    </Card>
  );
}
