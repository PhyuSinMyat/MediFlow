import { useState } from "react";
import { Box, Button, Card, CardContent, Chip, Skeleton, Stack, Typography } from "@mui/material";
import BoltIcon from "@mui/icons-material/Bolt";
import { C, shadow } from "../theme.js";
import { ambulanceStatusInfo, formatMinutes } from "./conflictUiUtils.js";
import ResolveAllDialog from "./ResolveAllDialog.jsx";

// The "Conflict Command Center" — a live per-ambulance board so the
// Director can read the whole fleet's status at a glance instead of opening
// conflicts one at a time. Every tile reuses dashboardController's
// getAmbulanceCoverage output verbatim (already computed from the real
// Roster for today) — this board is a different presentation of that data,
// not a second coverage calculation.
export default function ConflictCommandCenter({ conflicts, kpis, dashboard, loading, onResolved }) {
  const [resolveAllOpen, setResolveAllOpen] = useState(false);
  const openConflicts = conflicts.filter((c) => c.status === "open");

  if (loading && !dashboard) return <Skeleton variant="rounded" height={260} sx={{ mb: 2.5 }} />;
  if (!dashboard) return null;

  const coverage = dashboard.ambulanceCoverage || [];

  return (
    <Card variant="outlined" sx={{ mb: 2.5, boxShadow: shadow }}>
      <CardContent>
        <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }} mb={2}>
          <Box>
            <Typography fontWeight={700} fontSize={14}>Conflict Command Center</Typography>
            <Typography variant="caption" color="text.secondary">Live fleet status for today, {dashboard.date}</Typography>
          </Box>
          <Button
            variant="contained" startIcon={<BoltIcon />} disabled={openConflicts.length === 0}
            onClick={() => setResolveAllOpen(true)}
          >
            Resolve All ({openConflicts.length})
          </Button>
        </Stack>

        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 1.25, mb: 2 }}>
          {coverage.map((row) => {
            const info = ambulanceStatusInfo(row.status);
            return (
              <Box
                key={row.ambulance}
                sx={{
                  p: 1.25, borderRadius: 2, border: "1px solid", borderColor: `${info.color}40`,
                  bgcolor: `${info.color}0d`, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1,
                }}
              >
                <Stack direction="row" spacing={1} sx={{ alignItems: "center", minWidth: 0 }}>
                  <span style={{ fontSize: 16 }}>🚑</span>
                  <Typography fontWeight={700} fontSize={12.5} noWrap>{row.ambulance}{row.standby ? " (standby)" : ""}</Typography>
                </Stack>
                <Chip size="small" label={`${info.emoji} ${info.label}`} sx={{ bgcolor: `${info.color}22`, color: info.color, fontWeight: 700, fontSize: 10.5 }} />
              </Box>
            );
          })}
        </Box>

        <Stack direction="row" spacing={4} useFlexGap sx={{ flexWrap: "wrap", pt: 1.5, borderTop: "1px solid", borderColor: "divider" }}>
          <Stat label="Operational Readiness" value={`${dashboard.healthScore}%`} />
          <Stat label="Critical Issues" value={kpis?.criticalConflicts ?? "—"} color={kpis?.criticalConflicts ? C.red : undefined} />
          <Stat label="Avg. Resolution Time" value={formatMinutes(kpis?.avgResolutionMinutes)} />
        </Stack>
      </CardContent>

      <ResolveAllDialog
        open={resolveAllOpen} onClose={() => setResolveAllOpen(false)}
        conflicts={openConflicts} onResolved={onResolved} readinessScore={dashboard.healthScore}
      />
    </Card>
  );
}

function Stat({ label, value, color }) {
  return (
    <Box>
      <Typography variant="h6" fontWeight={800} sx={{ color: color || C.text }}>{value}</Typography>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
    </Box>
  );
}
