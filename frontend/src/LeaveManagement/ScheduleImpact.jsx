import { Box, Card, CardContent, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import { riskColor } from "./leaveUiUtils.js";

const STATUS_LABEL = {
  covered: "Covered", "understaffed-partial": "Short-staffed", "understaffed-full": "Uncovered",
  "not-applicable": "Off",
};
const STATUS_RISK = {
  covered: "Green", "understaffed-partial": "Orange", "understaffed-full": "Red", "not-applicable": null,
};

// Schedule Impact — per-day breakdown of exactly which shift/ambulance is
// affected and who (if anyone) ends up covering it.
export default function ScheduleImpact({ impact }) {
  const rows = impact.shiftBreakdown;
  if (!rows || rows.length === 0) return null;

  return (
    <Card variant="outlined">
      <CardContent>
        <Typography fontWeight={700} fontSize={13.5}>Schedule Impact</Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block" }} mb={1.5}>
          {impact.ambulance}
        </Typography>
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                {["Date", `${impact.staff?.role || "Role"}`, `${rows[0]?.otherRole || "Other role"}`, "Coverage"].map((h) => (
                  <TableCell key={h} sx={{ fontSize: 10.5, fontWeight: 700, color: "text.secondary", textTransform: "uppercase", whiteSpace: "nowrap", px: 1 }}>{h}</TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((d) => (
                <TableRow key={d.date}>
                  <TableCell sx={{ fontSize: 12, whiteSpace: "nowrap", px: 1 }}>{d.date.slice(5)}</TableCell>
                  <TableCell sx={{ fontSize: 12, whiteSpace: "nowrap", px: 1 }}>
                    {d.resultingStatus === "not-applicable" ? "Off" : d.coverFound ? d.coverName : "On leave"}
                  </TableCell>
                  <TableCell sx={{ fontSize: 12, whiteSpace: "nowrap", px: 1 }}>
                    {d.otherRoleWorking == null ? "—" : d.otherRoleWorking ? d.otherRoleName : "Not working"}
                  </TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap", px: 1 }}>
                    {STATUS_RISK[d.resultingStatus] ? (
                      <Typography sx={{ fontSize: 12, fontWeight: 700, color: riskColor(STATUS_RISK[d.resultingStatus]) }}>
                        {STATUS_LABEL[d.resultingStatus]}
                      </Typography>
                    ) : (
                      <Typography sx={{ fontSize: 12, color: "text.disabled" }}>{STATUS_LABEL[d.resultingStatus]}</Typography>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      </CardContent>
    </Card>
  );
}
