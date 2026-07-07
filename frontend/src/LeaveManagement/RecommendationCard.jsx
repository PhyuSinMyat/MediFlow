import { Box, Card, CardContent, Chip, LinearProgress, Stack, Typography } from "@mui/material";
import { decisionColor, scoreTier } from "./leaveUiUtils.js";

const SCORE_PARTS = [
  { key: "coverageComponent", label: "Shift coverage", max: 45 },
  { key: "benchComponent", label: "Backup bench depth", max: 15 },
  { key: "conflictComponent", label: "No high-severity conflicts", max: 20 },
  { key: "overtimeComponent", label: "Overtime margin", max: 10 },
  { key: "documentComponent", label: "Document not flagged", max: 10 },
];

// Deliberately NOT called "AIRecommendationCard" — the decision comes from
// five explicit, deterministic rules over real roster data (see
// leaveImpactService.js), never a generative model. The score is labeled
// "Decision Score (rule-weighted)" everywhere in this UI, never "confidence"
// or "% match", to avoid implying an AI judgement that isn't happening.
export default function RecommendationCard({ impact }) {
  const rec = impact.recommendation;
  if (!rec) return null;

  if (!rec.decision) {
    return (
      <Card variant="outlined">
        <CardContent>
          <Typography fontWeight={700} fontSize={13.5} mb={1}>Recommendation</Typography>
          <Chip label="Manual review required" color="warning" size="small" sx={{ mb: 1 }} />
          {rec.reasons?.map((r, i) => <Typography key={i} variant="body2" color="text.secondary">{r}</Typography>)}
        </CardContent>
      </Card>
    );
  }

  const breakdown = rec.scoreBreakdown || {};
  const tier = scoreTier(rec.confidenceScore);
  const decColor = decisionColor(rec.decision);

  return (
    <Card variant="outlined">
      <CardContent>
        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }} mb={1.5}>
          <Typography fontWeight={700} fontSize={13.5}>Recommendation</Typography>
          <Chip
            label={rec.decision}
            sx={{ bgcolor: `${decColor}22`, color: decColor, fontWeight: 700 }}
          />
        </Stack>

        <Stack spacing={0.5} mb={1.75}>
          {rec.reasons?.map((r, i) => (
            <Typography key={i} variant="body2" fontSize={13}>• {r}</Typography>
          ))}
        </Stack>

        <Stack
          direction="row"
          spacing={2}
          sx={{ alignItems: "center", p: 1.25, borderRadius: 2, bgcolor: `${tier.color}0d`, border: "1px solid", borderColor: `${tier.color}33` }}
        >
          <ScoreRing value={rec.confidenceScore} color={tier.color} />
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: "baseline" }}>
              <Typography variant="caption" fontWeight={800} sx={{ color: tier.color, letterSpacing: 0.3 }}>
                {tier.label.toUpperCase()}
              </Typography>
              <Typography variant="caption" color="text.secondary">Decision Score (rule-weighted)</Typography>
            </Stack>
            <Stack spacing={0.5} mt={0.75}>
              {SCORE_PARTS.map((p) => (
                <Box key={p.key}>
                  <Stack direction="row" sx={{ justifyContent: "space-between" }}>
                    <Typography variant="caption" color="text.secondary" fontSize={10.5}>{p.label}</Typography>
                    <Typography variant="caption" fontSize={10.5} fontWeight={600}>{breakdown[p.key]}/{p.max}</Typography>
                  </Stack>
                  <LinearProgress
                    variant="determinate"
                    value={p.max ? (100 * (breakdown[p.key] ?? 0)) / p.max : 0}
                    sx={{ height: 4, bgcolor: `${tier.color}1a`, "& .MuiLinearProgress-bar": { bgcolor: tier.color } }}
                  />
                </Box>
              ))}
            </Stack>
          </Box>
        </Stack>
      </CardContent>
    </Card>
  );
}

function ScoreRing({ value, color }) {
  const size = 56, stroke = 5, r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const offset = c * (1 - Math.max(0, Math.min(100, value)) / 100);
  return (
    <Box sx={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`${color}22`} strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke}
          strokeDasharray={c} strokeDashoffset={offset} strokeLinecap="round"
          style={{ transition: "stroke-dashoffset 0.4s ease" }}
        />
      </svg>
      <Box sx={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Typography fontWeight={800} fontSize={15} sx={{ color }}>{value}</Typography>
      </Box>
    </Box>
  );
}
