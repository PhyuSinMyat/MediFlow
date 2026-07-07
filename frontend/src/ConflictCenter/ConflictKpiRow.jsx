import { useEffect, useState } from "react";
import { Box, Card, Skeleton, Stack, Tooltip, Typography } from "@mui/material";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import ReportProblemIcon from "@mui/icons-material/ReportProblem";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import TimerIcon from "@mui/icons-material/Timer";
import UpcomingIcon from "@mui/icons-material/Upcoming";
import SpeedIcon from "@mui/icons-material/Speed";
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

function KpiCard({ icon, label, display, color, tooltip, suffix = "", format }) {
  const shown = display === null || display === undefined ? "—" : (format ? format(display) : `${display}${suffix}`);
  return (
    <Tooltip title={tooltip} arrow>
      <Card
        variant="outlined"
        sx={{
          p: 2, flex: "1 1 200px", minWidth: 180, borderRadius: 3, cursor: "default",
          transition: "transform 0.15s ease, box-shadow 0.15s ease",
          boxShadow: shadow,
          "&:hover": { transform: "translateY(-2px)", boxShadow: shadowMd, borderColor: color },
        }}
      >
        <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
          <Box sx={{ width: 38, height: 38, borderRadius: 2, bgcolor: `${color}1a`, color, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            {icon}
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h5" fontWeight={800} sx={{ color: C.text, lineHeight: 1.1 }}>
              {shown}
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap>{label}</Typography>
          </Box>
        </Stack>
      </Card>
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

  if (loading && !kpis) {
    return (
      <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: "wrap", mb: 2.5 }}>
        {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} variant="rounded" width={200} height={70} />)}
      </Stack>
    );
  }

  return (
    <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: "wrap", mb: 2.5 }}>
      <KpiCard
        icon={<WarningAmberIcon />} color={C.blue} label="Active Conflicts" display={active}
        tooltip="Every open conflict across both the Monthly Schedule and weekly Shift patterns, regardless of severity."
      />
      <KpiCard
        icon={<ReportProblemIcon />} color={C.red} label="Critical Conflicts" display={critical}
        tooltip='Open conflicts at this system’s highest detected severity (High) — e.g. a leave/shift contradiction or a severe rest/overtime breach.'
      />
      <KpiCard
        icon={<CheckCircleIcon />} color={C.green} label="Resolved Today" display={resolvedToday}
        tooltip="Conflicts marked resolved (any action) today, from the permanent Resolution History log."
      />
      <KpiCard
        icon={<TimerIcon />} color={C.purple} label="Avg. Resolution Time" display={kpis?.avgResolutionMinutes === null ? null : avgResolution} format={formatMinutes}
        tooltip={`Average time between detection and resolution, over the last ${kpis?.windowDays ?? 30} days. Shows — when nothing has been resolved in that window.`}
      />
      <KpiCard
        icon={<UpcomingIcon />} color={C.orange} label="Upcoming High-Risk Shifts" display={upcoming}
        tooltip="Distinct ambulance/date pairs in the next 7 days with an open High-severity or staffing-shortage conflict."
      />
      <KpiCard
        icon={<SpeedIcon />} color={C.teal} label="Operational Readiness" display={readiness} suffix="%"
        tooltip={`Composite score (attendance, ambulance utilisation, backup readiness, schedule coverage, minus open conflicts) from the Director dashboard.${dashboard?.healthBand ? ` Currently: ${dashboard.healthBand}.` : ""}`}
      />
    </Stack>
  );
}
