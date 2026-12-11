/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Development only: /api is proxied to a running `uvicorn web.app:...` so the backend needs
// no CORS or static-serving changes. Override with SATTSR_API_URL.
export default defineConfig({
  plugins: [react()],
  // three.js (the landing page's 3D hero) is its own lazy chunk, ~560 kB minified; that size is expected.
  build: { chunkSizeWarningLimit: 700 },
  server: { proxy: { "/api": process.env.SATTSR_API_URL ?? "http://localhost:8000" } },
  preview: { proxy: { "/api": process.env.SATTSR_API_URL ?? "http://localhost:8000" } },
  // css: the design-token tests read the stylesheets as raw text, which vitest blanks unless CSS is processed.
  test: { environment: "node", include: ["src/**/*.test.ts"], css: { include: [/.+/] } },
});
