import { useEffect, useState } from "react";
import { Box, Card, CardContent, Chip, Stack, Typography } from "@mui/material";
import TrendingUpIcon from "@mui/icons-material/TrendingUp";
import http from "../http.js";
import { socket } from "../App.jsx";
import { severityColor, relativeTime } from "./conflictUiUtils.js";

// Recurring Risk panel — GET /api/conflicts/recurring-risks surfaces
// staff/conflict-type pairs that have recurred 3+ times in the last 30
// days (conflictRiskService.js), so a chronic pattern (e.g. the same driver
// hitting Rest Period Breach every week) is visible as one entry instead of
// blending into the general conflict list as several unrelated-looking rows.
// Self-contained (own fetch, same "conflicts:updated" refresh signal
// useConflicts.js listens to) rather than threaded through that hook, to
// keep this an additive panel.
export default function RecurringRiskPanel() {
  const [risks, setRisks] = useState([]);
  const [loading, setLoading] = useState(true);

  function fetchRisks() {
    http.get("/api/conflicts/recurring-risks").then((data) => {
      setRisks(Array.isArray(data) ? data : []);
      setLoading(false);
    }).catch(() => setLoading(false));
  }

  useEffect(() => {
    fetchRisks();
    socket.on("conflicts:updated", fetchRisks);
    return () => socket.off("conflicts:updated", fetchRisks);
  }, []);

  if (loading || risks.length === 0) return null;

  return (
    <Card variant="outlined" sx={{ borderRadius: 3, mb: 2.5 }}>
      <CardContent>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 1.5 }}>
          <TrendingUpIcon fontSize="small" sx={{ color: severityColor("Medium") }} />
          <Typography fontWeight={700} fontSize={14}>Recurring Risk</Typography>
          <Typography variant="caption" color="text.secondary">
            Same staff member + conflict type recurring 3+ times in the last {risks[0]?.windowDays ?? 30} days
          </Typography>
        </Stack>

        <Stack spacing={1}>
          {risks.map((r) => (
            <Box
              key={`${r.staff}|${r.type}`}
              sx={{
                display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap",
                p: 1.25, borderRadius: 2, bgcolor: `${severityColor(r.riskLevel)}0d`,
                border: (theme) => `1px solid ${severityColor(r.riskLevel)}33`,
              }}
            >
              <Chip
                size="small" label={r.riskLevel}
                sx={{ bgcolor: `${severityColor(r.riskLevel)}22`, color: severityColor(r.riskLevel), fontWeight: 700 }}
              />
              <Typography variant="body2" fontWeight={600}>{r.staff}</Typography>
              <Typography variant="body2" color="text.secondary">{r.type}</Typography>
              {r.ambulances.length > 0 && (
                <Typography variant="caption" color="text.secondary">({r.ambulances.join(", ")})</Typography>
              )}
              <Box sx={{ flex: 1 }} />
              <Typography variant="caption" color="text.secondary">
                {r.occurrences}× in {r.windowDays}d{r.openOccurrences ? ` · ${r.openOccurrences} still open` : ""}
              </Typography>
              <Typography variant="caption" color="text.disabled">last {relativeTime(r.lastDetectedAt)}</Typography>
            </Box>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}
