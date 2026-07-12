import { useEffect, useState } from "react";
import { Card, CardContent, Chip, Stack, Typography } from "@mui/material";
import HistoryEduIcon from "@mui/icons-material/HistoryEdu";
import http from "../http.js";
import { relativeTime } from "./conflictUiUtils.js";

// Resolution Precedent — GET /api/conflicts/:id/precedents
// (conflictRiskService.findResolutionPrecedents) shows how the same
// (staff, type) pair was resolved the last few times, from ConflictHistory.
// The counterpart to RecurringRiskPanel.jsx: that flags a pattern exists
// across the whole board, this shows what was actually done about it for
// the one conflict currently open in the drawer.
export default function ResolutionPrecedent({ conflict }) {
  const [precedents, setPrecedents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!conflict?.id) return;
    setLoading(true);
    http.get(`/api/conflicts/${conflict.id}/precedents`).then((data) => {
      setPrecedents(Array.isArray(data) ? data : []);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [conflict?.id]);

  if (loading || precedents.length === 0) return null;

  return (
    <Card variant="outlined">
      <CardContent>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 1.25 }}>
          <HistoryEduIcon fontSize="small" color="action" />
          <Typography fontWeight={700} fontSize={13.5}>Resolution Precedent</Typography>
          <Typography variant="caption" color="text.secondary">
            Last {precedents.length} time{precedents.length === 1 ? "" : "s"} this recurred
          </Typography>
        </Stack>

        <Stack spacing={1}>
          {precedents.map((p) => (
            <Stack key={p.conflictId} direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }} useFlexGap>
              <Chip size="small" label={p.actionTaken.replace(/_/g, " ")} variant="outlined" />
              <Typography variant="body2" fontSize={12.5}>{p.newAssignment}</Typography>
              <Typography variant="caption" color="text.secondary">
                · resolved in {p.resolutionMinutes < 60 ? `${p.resolutionMinutes}m` : `${Math.round(p.resolutionMinutes / 60)}h`} · {relativeTime(p.resolvedAt)}
              </Typography>
            </Stack>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}
