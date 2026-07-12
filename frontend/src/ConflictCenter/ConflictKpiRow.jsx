import { useEffect, useState } from "react";
import { Box, Chip, Skeleton, Stack, Tooltip, Typography } from "@mui/material";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import ReportProblemIcon from "@mui/icons-material/ReportProblem";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import TimerIcon from "@mui/icons-material/Timer";
import UpcomingIcon from "@mui/icons-material/Upcoming";
import SpeedIcon from "@mui/icons-material/Speed";
import HourglassBottomIcon from "@mui/icons-material/HourglassBottom";
import { C, shadow, shadowMd } from "../theme.js";
import { formatMinutes } from "./conflictUiUtils.js";

// Counts up from 0 to `value` over ~500ms — a real number animating in, not
// a fabricated trend. No historical KPI snapshots are stored anywhere in
// this app, so a "+12% vs last week"-style trend indicator would have to be
// invented; every card intentionally omits one rather than faking it (see
// the tooltip on each card for what it actually measures instead).
function useCountUp(value) {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    if (value === null || value === undefined) { setDisplay(null); return; }
    let raf;
    const start = performance ? performance.now() : Date.now();
    const duration = 500;
    const from = 0;
    function tick(now) {
      const elapsed = (performance ? performance.now() : Date.now()) - start;
      const t = Math.min(1, elapsed / duration);
      setDisplay(Math.round(from + (value - from) * (1 - Math.pow(1 - t, 3))));
      if (t < 1) raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return display;
}

// Same visual language as the Director Dashboard's overview tiles: icon
// badge top-left, a status pill top-right, big number, label, short
// caption — restyled from the previous single-row icon+number layout to
// match that convention instead of being a visually distinct one-off.
const BADGE_COLORS = { LIVE: C.teal, ACTIVE: C.orange, REVIEW: C.purple, ACTION: C.red };

function KpiCard({ icon, label, display, color, tooltip, caption, badge, suffix = "", format }) {
  const shown = display === null || display === undefined ? "—" : (format ? format(display) : `${display}${suffix}`);
  const badgeColor = BADGE_COLORS[badge] || C.muted;
  return (
    <Tooltip title={tooltip} arrow>
      <Box
        sx={{
          p: 2, borderRadius: 3, cursor: "default", bgcolor: "background.paper",
          border: "1px solid", borderColor: "divider",
          transition: "transform 0.15s ease, box-shadow 0.15s ease",
          boxShadow: shadow,
          "&:hover": { transform: "translateY(-2px)", boxShadow: shadowMd, borderColor: color },
        }}
      >
        <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "flex-start", mb: 1.5 }}>
          <Box sx={{ width: 36, height: 36, borderRadius: 2, bgcolor: `${color}1a`, color, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            {icon}
          </Box>
          {badge && (
            <Chip
              size="small" label={badge}
              sx={{ height: 20, fontSize: 10, fontWeight: 800, letterSpacing: 0.3, bgcolor: `${badgeColor}18`, color: badgeColor }}
            />
          )}
        </Stack>
        <Typography variant="h4" fontWeight={800} sx={{ color: C.text, lineHeight: 1.15 }}>{shown}</Typography>
        <Typography variant="body2" fontWeight={700} sx={{ mt: 0.25 }}>{label}</Typography>
        {caption && <Typography variant="caption" color="text.secondary">{caption}</Typography>}
      </Box>
    </Tooltip>
  );
}

export default function ConflictKpiRow({ kpis, dashboard, loading }) {
  const active = useCountUp(kpis?.activeConflicts);
  const critical = useCountUp(kpis?.criticalConflicts);
  const resolvedToday = useCountUp(kpis?.resolvedToday);
  const upcoming = useCountUp(kpis?.upcomingHighRiskShifts);
  const readiness = useCountUp(dashboard?.healthScore);
  const avgResolution = useCountUp(kpis?.avgResolutionMinutes);
  const slaBreaches = useCountUp(kpis?.slaBreaches);

  const gridSx = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 2, mb: 2.5 };

  if (loading && !kpis) {
    return (
      <Box sx={gridSx}>
        {Array.from({ length: 7 }).map((_, i) => <Skeleton key={i} variant="rounded" height={112} />)}
      </Box>
    );
  }

  return (
    <Box sx={gridSx}>
      <KpiCard
        icon={<WarningAmberIcon />} color={C.indigo} label="Active Conflicts" display={active}
        badge="ACTIVE" caption="Across schedule & shifts"
        tooltip="Every open conflict across both the Monthly Schedule and weekly Shift patterns, regardless of severity."
      />
      <KpiCard
        icon={<ReportProblemIcon />} color={C.red} label="Critical Conflicts" display={critical}
        badge="ACTION" caption="High severity, unresolved"
        tooltip='Open conflicts at this system’s highest detected severity (High) — e.g. a leave/shift contradiction or a severe rest/overtime breach.'
      />
      <KpiCard
        icon={<CheckCircleIcon />} color={C.green} label="Resolved Today" display={resolvedToday}
        badge="LIVE" caption="From Resolution History"
        tooltip="Conflicts marked resolved (any action) today, from the permanent Resolution History log."
      />
      <KpiCard
        icon={<TimerIcon />} color={C.purple} label="Avg. Resolution Time" display={kpis?.avgResolutionMinutes === null ? null : avgResolution} format={formatMinutes}
        badge="REVIEW" caption={`Last ${kpis?.windowDays ?? 30} days`}
        tooltip={`Average time between detection and resolution, over the last ${kpis?.windowDays ?? 30} days. Shows — when nothing has been resolved in that window.`}
      />
      <KpiCard
        icon={<UpcomingIcon />} color={C.orange} label="Upcoming High-Risk Shifts" display={upcoming}
        badge="REVIEW" caption="Next 7 days"
        tooltip="Distinct ambulance/date pairs in the next 7 days with an open High-severity or staffing-shortage conflict."
      />
      <KpiCard
        icon={<HourglassBottomIcon />} color={C.red} label="SLA Breaches" display={slaBreaches}
        badge="ACTION" caption="Past severity threshold"
        tooltip="Open conflicts past their severity-scaled resolution SLA (High: 4h, Medium: 24h, Low: 72h since detection)."
      />
      <KpiCard
        icon={<SpeedIcon />} color={C.teal} label="Operational Readiness" display={readiness} suffix="%"
        badge="LIVE" caption={dashboard?.healthBand || "Composite score"}
        tooltip={`Composite score (attendance, ambulance utilisation, backup readiness, schedule coverage, minus open conflicts) from the Director dashboard.${dashboard?.healthBand ? ` Currently: ${dashboard.healthBand}.` : ""}`}
      />
    </Box>
  );
}
