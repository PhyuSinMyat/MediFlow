import { Box, Card, CardContent, Chip, LinearProgress, Radio, Stack, Typography } from "@mui/material";

// Deliberately named "Smart", not "AI" — same convention as
// LeaveManagement/RecommendationCard.jsx: this ranks real candidates via
// recommendationService.rankCandidates' deterministic weighted scorer
// (availability/role-match/workload-balance/rest/emergency-history), never
// a generative model, so it's never labeled as one.
export default function SmartRecommendations({ conflict, candidates, loading, selectedStaffId, onSelect }) {
  const coveragePct = conflict.insight?.operationalImpact?.coveragePct;

  return (
    <Card variant="outlined">
      <CardContent>
        <Typography fontWeight={700} fontSize={13.5} mb={0.25}>Smart Resolution Recommendations</Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block" }} mb={1.5}>
          Ranked by availability, role match, workload balance, rest, and emergency-response history — rule-weighted, not AI-generated.
        </Typography>

        {loading && <LinearProgress sx={{ my: 2 }} />}
        {!loading && candidates.length === 0 && (
          <Typography variant="body2" color="text.secondary">No ranked candidates are available for this conflict.</Typography>
        )}

        <Stack spacing={1}>
          {candidates.slice(0, 3).map((c, i) => (
            <Box
              key={c.staffId}
              onClick={() => onSelect(c.staffId)}
              sx={{
                border: "1px solid", borderColor: selectedStaffId === c.staffId ? "primary.main" : "divider",
                borderRadius: 2, p: 1.25, cursor: "pointer", bgcolor: i === 0 ? "action.hover" : "transparent",
              }}
            >
              <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
                <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                  <Radio size="small" checked={selectedStaffId === c.staffId} sx={{ p: 0 }} />
                  <Typography fontWeight={700} fontSize={12.5}>Recommendation #{i + 1} — {c.name}</Typography>
                </Stack>
                <Typography fontWeight={800} fontSize={12.5} color="primary.main">{c.score}% suitability</Typography>
              </Stack>
              <Stack direction="row" spacing={0.75} useFlexGap mt={0.75} sx={{ flexWrap: "wrap" }}>
                <Chip size="small" label={c.available ? "Available" : "Not available"} color={c.available ? "success" : "default"} variant="outlined" />
                <Chip size="small" label="Role match" color="success" variant="outlined" />
                <Chip size="small" label={`${c.weeklyHours}h this week`} variant="outlined" />
                {c.restHours != null && <Chip size="small" label={`${c.restHours}h rest`} variant="outlined" />}
              </Stack>
              <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                Expected resolution: {coveragePct !== null && coveragePct !== undefined ? "100% coverage restored" : "Conflict fully resolved"}
              </Typography>
            </Box>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}
