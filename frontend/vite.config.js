import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    // Allows access through tunnels (ngrok/localtunnel) whose Host header
    // Vite would otherwise reject as unrecognized.
    allowedHosts: true,
    proxy: {
      "/api":       "http://localhost:3001",
      "/webhook":   "http://localhost:3001",
      "/socket.io": { target: "http://localhost:3001", ws: true },
    },
  },
});
