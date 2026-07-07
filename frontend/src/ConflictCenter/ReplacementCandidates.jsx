import { Avatar, Box, Button, Card, CardContent, Chip, Grid, LinearProgress, Stack, Typography } from "@mui/material";
import { initials } from "../LeaveManagement/leaveUiUtils.js";

// Candidate cards backed entirely by recommendationService.rankCandidates —
// no photo or certification field exists anywhere in the Staff schema, so
// cards use an initials avatar and drop "Certification" rather than
// fabricate either. "View Schedule"/"View Profile" aren't included either:
// there's no per-staff schedule view or profile page this app can actually
// link to yet, and a button that does nothing is its own kind of
// fabrication — only "Assign" (a real, working action) is offered.
export default function ReplacementCandidates({ candidates, loading, selectedStaffId, onSelect, onAssign, busy }) {
  return (
    <Card variant="outlined">
      <CardContent>
        <Typography fontWeight={700} fontSize={13.5} mb={1.5}>Replacement Candidates</Typography>
        {loading && <LinearProgress sx={{ mb: 1 }} />}
        {!loading && candidates.length === 0 && (
          <Typography variant="body2" color="text.secondary">No qualified candidates found.</Typography>
        )}
        <Grid container spacing={1.5}>
          {candidates.map((c) => {
            const selected = selectedStaffId === c.staffId;
            return (
              <Grid item xs={12} sm={6} key={c.staffId}>
                <Box
                  onClick={() => onSelect(c.staffId)}
                  sx={{
                    border: "1px solid", borderColor: selected ? "primary.main" : "divider",
                    borderRadius: 2, p: 1.5, cursor: "pointer", height: "100%",
                  }}
                >
                  <Stack direction="row" spacing={1.25} sx={{ alignItems: "center" }} mb={1}>
                    <Avatar sx={{ width: 34, height: 34, fontSize: 13, bgcolor: "primary.main" }}>{initials(c.name)}</Avatar>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography fontWeight={700} fontSize={12.5} noWrap>{c.name}</Typography>
                      <Typography variant="caption" color="text.secondary">{c.role}</Typography>
                    </Box>
                    <Box sx={{ flex: 1 }} />
                    <Typography fontWeight={800} fontSize={13} color="primary.main">{c.score}%</Typography>
                  </Stack>

                  <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: "wrap", mb: 1.25 }}>
                    <Chip size="small" label={c.available ? "Available" : "Not available"} color={c.available ? "success" : "default"} variant="outlined" />
                    <Chip size="small" label={`${c.weeklyHours}h this week`} variant="outlined" />
                    {c.restHours != null && <Chip size="small" label={`${c.restHours}h rest`} variant="outlined" />}
                    {c.emergencyHistory > 0 && <Chip size="small" label={`${c.emergencyHistory} callout(s)`} variant="outlined" />}
                  </Stack>

                  <Button
                    size="small" fullWidth variant={selected ? "contained" : "outlined"} disabled={busy}
                    onClick={(e) => { e.stopPropagation(); onAssign(c.staffId); }}
                  >
                    Assign
                  </Button>
                </Box>
              </Grid>
            );
          })}
        </Grid>
      </CardContent>
    </Card>
  );
}
