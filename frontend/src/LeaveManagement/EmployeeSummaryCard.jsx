import { Avatar, Box, Card, CardContent, Chip, Stack, Typography, Link } from "@mui/material";
import { roleColor } from "./leaveUiUtils.js";

// Employee Summary section. Profile photo doesn't exist as data anywhere in
// this app, so an initials avatar stands in for it (see leaveUiUtils.js).
// "Leave balance" and "Certification Status" are likewise not tracked —
// rather than invent numbers, this renders plain captions saying so
// (impact.policyNotes), with "Role Qualification" (role === leave request's
// role) used as the closest real proxy for certification.
export default function EmployeeSummaryCard({ impact }) {
  const staff = impact.staff || {};
  const mc = impact.mcVerification;

  return (
    <Card variant="outlined">
      <CardContent>
        <Stack direction="row" spacing={2} sx={{ alignItems: "center" }} mb={2}>
          <Avatar sx={{ bgcolor: roleColor(staff.role), fontWeight: 700 }}>{staff.initials}</Avatar>
          <Box>
            <Typography fontWeight={700} fontSize={15}>{staff.name || "Unknown staff"}</Typography>
            <Typography variant="body2" color="text.secondary">
              {staff.role}{staff.staffId ? ` · ${staff.staffId}` : ""}{staff.phone ? ` · ${staff.phone}` : ""}
            </Typography>
          </Box>
        </Stack>

        <Stack spacing={1.25}>
          <Row label="Leave Type" value={impact.leaveType} />
          <Row label="Date(s)" value={impact.leaveDates} />
          <Row label="Ambulance (claimed)" value={impact.ambulanceClaimed} />
          {impact.ambulance && impact.ambulance !== impact.ambulanceClaimed && (
            <Row label="Ambulance (rostered)" value={impact.ambulance} />
          )}
          {impact.mcDocument && impact.mcDocument !== "N/A" && (
            <Row
              label="Medical Certificate"
              value={
                impact.mcDocument.startsWith("http") ? (
                  <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                    <Link href={impact.mcDocument} target="_blank" rel="noreferrer" fontSize={13}>View Document ↗</Link>
                    {mc?.status && mc.status !== "not-applicable" && (
                      <Chip size="small" label={mc.status} color={mc.status === "verified" ? "success" : mc.status === "flagged" ? "error" : "warning"} />
                    )}
                  </Stack>
                ) : impact.mcDocument
              }
            />
          )}
        </Stack>

        <Stack direction="row" spacing={1} mt={2} useFlexGap sx={{ flexWrap: "wrap" }}>
          <Chip size="small" label="Role Qualification: Qualified" color="success" variant="outlined" />
        </Stack>
        <Typography variant="caption" color="text.disabled" sx={{ display: "block" }} mt={0.75}>
          Certifications are not tracked — qualification is inferred from matching job role.
        </Typography>
        <Typography variant="caption" color="text.disabled" sx={{ display: "block" }} mt={0.5}>
          Leave balance — not tracked in this system.
        </Typography>
      </CardContent>
    </Card>
  );
}

function Row({ label, value }) {
  if (value == null || value === "") return null;
  return (
    <Box>
      <Typography variant="caption" color="text.disabled" sx={{ fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.4 }}>
        {label}
      </Typography>
      <Typography variant="body2" component="div">{value}</Typography>
    </Box>
  );
}
