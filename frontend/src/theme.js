import { createTheme } from "@mui/material/styles";

// Copied literal values — keep in sync with the C/G/shadow tokens in
// App.jsx (that file doesn't export them, and importing across the boundary
// would couple this file to App.jsx's internals for a handful of hex
// strings). This is the only place in the app that uses Material UI —
// everywhere else stays hand-rolled — so this theme exists to make MUI
// features (Leave Decision Support, Conflict Intelligence Center) look
// native to the rest of the app rather than like a foreign component-library
// patch. Shared across every MUI "island" feature — do not fork a second
// copy of these tokens into a feature folder.
const C = {
  bg: "#f5f5ff", card: "#ffffff", cardDeep: "#f3f4f6", border: "#e5e7eb",
  indigo: "#6366f1", indigoDk: "#4f46e5", purple: "#8b5cf6", teal: "#0d9488",
  green: "#16a34a", orange: "#ea580c", red: "#dc2626", blue: "#2563eb", yellow: "#d97706",
  text: "#111827", sub: "#4b5563", muted: "#9ca3af",
};

export const shadow = "0 1px 3px rgba(0,0,0,0.08), 0 1px 2px rgba(0,0,0,0.04)";
export const shadowMd = "0 4px 16px rgba(99,102,241,0.10), 0 2px 6px rgba(0,0,0,0.06)";

export const muiTheme = createTheme({
  palette: {
    primary: { main: C.indigo, dark: C.indigoDk },
    secondary: { main: C.purple },
    success: { main: C.green },
    warning: { main: C.orange },
    error: { main: C.red },
    info: { main: C.blue },
    background: { default: C.bg, paper: C.card },
    text: { primary: C.text, secondary: C.sub, disabled: C.muted },
    divider: C.border,
  },
  typography: {
    fontFamily: `"Inter","Segoe UI",Roboto,sans-serif`,
    fontSize: 13,
    button: { textTransform: "none", fontWeight: 700 },
  },
  shape: { borderRadius: 12 },
  components: {
    MuiPaper: { styleOverrides: { root: { boxShadow: shadow, backgroundImage: "none" } } },
    MuiButton: {
      styleOverrides: {
        root: { borderRadius: 8, fontSize: 12.5 },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { fontWeight: 600, fontSize: 11, borderRadius: 20 },
      },
    },
    MuiDrawer: { styleOverrides: { paper: { boxShadow: shadowMd } } },
    MuiLinearProgress: { styleOverrides: { root: { borderRadius: 20, height: 8 } } },
    MuiAlert: { styleOverrides: { root: { borderRadius: 10 } } },
  },
});

export { C };
