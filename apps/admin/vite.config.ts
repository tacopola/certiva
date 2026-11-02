import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// The service admin app: http://admin.certiva.localhost:5174
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  server: {
    port: 5174,
    // Keep the Host (admin.certiva.localhost): the API picks the admin routes by it
    proxy: { "/api": { target: "http://localhost:3000", changeOrigin: false } },
  },
});
