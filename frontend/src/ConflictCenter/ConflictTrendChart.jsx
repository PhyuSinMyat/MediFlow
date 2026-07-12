import { useMemo } from "react";
import { Box, Card, CardContent, Stack, Tooltip, Typography } from "@mui/material";
import ShowChartIcon from "@mui/icons-material/ShowChart";
import { severityColor } from "./conflictUiUtils.js";

const WINDOW_DAYS = 14;
const SEVERITIES = ["High", "Medium", "Low"];

function toDateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Detected-conflicts trend, last 14 days, stacked by severity — plain CSS
// bars rather than a charting library (this project has no chart dependency
// installed; adding one would mean touching package.json, outside this
// feature's file scope). Derived entirely from the `conflicts` prop
// useConflicts.js already fetches — no new endpoint.
export default function ConflictTrendChart({ conflicts }) {
  const { days, maxCount } = useMemo(() => {
    const today = new Date();
    const byDay = {};
    for (let i = WINDOW_DAYS - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      byDay[toDateStr(d)] = { date: toDateStr(d), High: 0, Medium: 0, Low: 0 };
    }
    const windowStart = new Date(today);
    windowStart.setDate(windowStart.getDate() - (WINDOW_DAYS - 1));
    windowStart.setHours(0, 0, 0, 0);

    for (const c of conflicts) {
      const detected = new Date(c.detectedAt);
      if (detected < windowStart) continue;
      const key = toDateStr(detected);
      if (byDay[key] && SEVERITIES.includes(c.severity)) byDay[key][c.severity]++;
    }

    const list = Object.values(byDay);
    const max = Math.max(1, ...list.map((d) => d.High + d.Medium + d.Low));
    return { days: list, maxCount: max };
  }, [conflicts]);

  if (!conflicts.length) return null;

  return (
    <Card variant="outlined" sx={{ borderRadius: 3, mb: 2.5 }}>
      <CardContent>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 1.5 }}>
          <ShowChartIcon fontSize="small" sx={{ color: severityColor("Medium") }} />
          <Typography fontWeight={700} fontSize={14}>Conflict Trend</Typography>
          <Typography variant="caption" color="text.secondary">Detected per day, last {WINDOW_DAYS} days</Typography>
        </Stack>

        <Box sx={{ display: "flex", alignItems: "flex-end", gap: 0.75, height: 120 }}>
          {days.map((d) => {
            const total = d.High + d.Medium + d.Low;
            return (
              <Tooltip
                key={d.date}
                title={`${d.date}: ${total} conflict${total === 1 ? "" : "s"}${total ? ` (${SEVERITIES.filter((s) => d[s]).map((s) => `${d[s]} ${s}`).join(", ")})` : ""}`}
              >
                <Box sx={{ flex: 1, display: "flex", flexDirection: "column-reverse", height: "100%", borderRadius: 0.5, overflow: "hidden", bgcolor: "action.hover" }}>
                  {SEVERITIES.map((sev) => {
                    const h = (d[sev] / maxCount) * 100;
                    if (!h) return null;
                    return <Box key={sev} sx={{ height: `${h}%`, bgcolor: severityColor(sev), width: "100%" }} />;
                  })}
                </Box>
              </Tooltip>
            );
          })}
        </Box>

        <Stack direction="row" spacing={2} sx={{ mt: 1.25 }}>
          {SEVERITIES.map((sev) => (
            <Stack key={sev} direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
              <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: severityColor(sev) }} />
              <Typography variant="caption" color="text.secondary">{sev}</Typography>
            </Stack>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}
