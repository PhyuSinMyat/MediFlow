import { Box, Card, CardContent, Chip, Radio, Stack, Typography } from "@mui/material";

// Smart Replacement Suggestions — ranked by recommendationService.rankCandidates
// (already a deterministic, weighted scorer used elsewhere in the app for
// conflict resolution; reused here unmodified, not reimplemented).
export default function ReplacementSuggestions({ impact, selectedStaffId, onSelect }) {
  const rs = impact.replacementSuggestions;
  if (!rs || rs.candidates.length === 0) return (
    <Card variant="outlined">
      <CardContent>
        <Typography fontWeight={700} fontSize={13.5} mb={1}>Smart Replacement Suggestions</Typography>
        <Typography variant="body2" color="text.secondary">No ranked candidates are available for this leave request.</Typography>
      </CardContent>
    </Card>
  );

  return (
    <Card variant="outlined">
      <CardContent>
        <Typography fontWeight={700} fontSize={13.5} mb={0.5}>Smart Replacement Suggestions</Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block" }} mb={1.5}>
          Ranked for {rs.rankedForDate}
        </Typography>

        <Stack spacing={1}>
          {rs.candidates.map((c, i) => (
            <Box
              key={c.staffId}
              onClick={() => onSelect(c.staffId)}
              sx={{
                border: "1px solid", borderColor: selectedStaffId === c.staffId ? "primary.main" : "divider",
                borderRadius: 2, p: 1.25, cursor: "pointer",
                bgcolor: i === 0 ? "action.hover" : "transparent",
              }}
            >
              <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
                <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                  <Radio size="small" checked={selectedStaffId === c.staffId} sx={{ p: 0 }} />
                  <Typography fontWeight={700} fontSize={12.5}>{c.name}</Typography>
                </Stack>
                <Typography fontWeight={800} fontSize={12.5} color="primary.main">{c.score}%</Typography>
              </Stack>
              <Stack direction="row" spacing={0.75} useFlexGap mt={0.75} sx={{ flexWrap: "wrap" }}>
                <Chip size="small" label={c.availableNow ? "Available" : "Not available"} color={c.availableNow ? "success" : "default"} variant="outlined" />
                <Chip size="small" label="Qualified for role" color="success" variant="outlined" />
                <Chip size="small" label={`${c.weeklyHours}h this week`} variant="outlined" />
                {c.restHours != null && <Chip size="small" label={`${c.restHours}h rest`} variant="outlined" />}
                {c.emergencyHistory > 0 && <Chip size="small" label={`${c.emergencyHistory} emergency callout(s)`} variant="outlined" />}
              </Stack>
            </Box>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}
