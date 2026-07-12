import { useEffect, useState } from "react";
import { Box, Card, CardContent, Chip, Stack, Typography } from "@mui/material";
import BatteryAlertIcon from "@mui/icons-material/BatteryAlert";
import http from "../http.js";
import { C } from "../theme.js";

// Low Leave Balance Alerts — GET /api/leave/low-balance-alerts
// (leaveBalanceService.computeLowBalanceAlerts) surfaces staff at/under 3
// remaining Annual Leave days, so the Director can plan ahead rather than
// discovering it only when that staff member's next request can't actually
// be granted. Self-contained fetch (own effect, refetch on the same
// "leave:updated" event LeaveManagement.jsx already listens for via its own
// hook) rather than threaded through the parent, keeping this additive.
export default function LowBalanceAlerts() {
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);

  function fetchAlerts() {
    http.get("/api/leave/low-balance-alerts").then((data) => {
      setAlerts(Array.isArray(data) ? data : []);
      setLoading(false);
    }).catch(() => setLoading(false));
  }

  useEffect(() => { fetchAlerts(); }, []);

  if (loading || alerts.length === 0) return null;

  return (
    <Card variant="outlined" sx={{ borderRadius: 3, mb: 2, borderColor: `${C.orange}55` }}>
      <CardContent>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 1.25 }}>
          <BatteryAlertIcon fontSize="small" sx={{ color: C.orange }} />
          <Typography fontWeight={700} fontSize={14}>Low Annual Leave Balance</Typography>
          <Typography variant="caption" color="text.secondary">3 days or fewer remaining this year</Typography>
        </Stack>

        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
          {alerts.map((a) => (
            <Chip
              key={a.staffId}
              size="small"
              label={`${a.name} (${a.role}) — ${a.remainingDays}/${a.entitlementDays}d left`}
              sx={{
                bgcolor: a.remainingDays <= 0 ? `${C.red}22` : `${C.orange}22`,
                color: a.remainingDays <= 0 ? C.red : C.orange,
                fontWeight: 600,
              }}
            />
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}
