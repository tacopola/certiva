import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  server: {
    port: 5173,
    // The backend runs on :3000. The proxy keeps /api on the same origin,
    // so the login cookie works like it does behind nginx. changeOrigin: false
    // keeps the Host header (pilot.certiva.localhost:5173): the API reads the tenant from it
    proxy: { "/api": { target: "http://localhost:3000", changeOrigin: false } },
  },
});
