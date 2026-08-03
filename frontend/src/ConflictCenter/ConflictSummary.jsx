import { Card, CardContent, Chip, Stack, Typography } from "@mui/material";
import { severityColor, statusColor, relativeTime } from "./conflictUiUtils.js";

export default function ConflictSummary({ conflict }) {
  return (
    <Card variant="outlined">
      <CardContent>
        <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "flex-start" }} mb={1.5}>
          <Typography fontWeight={700} fontSize={15}>{conflict.type}</Typography>
          <Chip size="small" label={conflict.severity} sx={{ bgcolor: `${severityColor(conflict.severity)}22`, color: severityColor(conflict.severity), fontWeight: 700 }} />
        </Stack>
        <Stack spacing={1}>
          <Row label="Conflict ID" value={conflict.id} mono />
          <Row label="Detected" value={`${relativeTime(conflict.detectedAt)} · ${new Date(conflict.detectedAt).toLocaleString()}`} />
          <Row label="Affected Ambulance" value={conflict.ambulance || "—"} />
          <Row label="Affected Shift" value={conflict.shift1} sub={conflict.shift2} />
          <Row label="Employee(s) Involved" value={conflict.staff} />
          <Row
            label="Current Status"
            value={<Chip size="small" label={conflict.status} sx={{ bgcolor: `${statusColor(conflict.status)}22`, color: statusColor(conflict.status), fontWeight: 700 }} />}
          />
          {conflict.status === "resolved" && (
            <Row label="Resolved" value={`${conflict.resolutionAction?.replace(/_/g, " ") || "—"} by ${conflict.resolvedBy || "system"}`} />
          )}
        </Stack>

        {conflict.type === "Overtime Breach" && conflict.meta?.workedDays?.length > 0 && (
          <Stack spacing={0.75} mt={2}>
            <Typography variant="caption" color="text.secondary">Worked days this week</Typography>
            {conflict.meta.workedDays.map((d, i) => (
              <Stack key={i} direction="row" sx={{ justifyContent: "space-between" }}>
                <Typography variant="body2" fontSize={12.5}>{d.date}</Typography>
                <Typography variant="body2" fontSize={12.5} color="text.secondary">{d.ambulance} · {d.role}</Typography>
              </Stack>
            ))}
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}

function Row({ label, value, sub, mono }) {
  return (
    <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "flex-start" }} spacing={2}>
      <Typography variant="caption" color="text.secondary" sx={{ pt: 0.25, flexShrink: 0 }}>{label}</Typography>
      <Stack sx={{ alignItems: "flex-end", textAlign: "right" }}>
        {typeof value === "string" ? <Typography variant="body2" fontFamily={mono ? "monospace" : undefined} fontSize={mono ? 11.5 : 13}>{value}</Typography> : value}
        {sub && <Typography variant="caption" color="text.secondary">{sub}</Typography>}
      </Stack>
    </Stack>
  );
}
