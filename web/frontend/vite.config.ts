/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Builds straight into web/static, which FastAPI already serves at "/". Stable,
// unhashed entry names keep the backend and its tests independent of each build.
export default defineConfig({
  plugins: [react()],
  base: "./",
  build: {
    outDir: "../static",
    emptyOutDir: true,
    cssCodeSplit: false,
    rolldownOptions: {
      output: {
        entryFileNames: "app.js",
        chunkFileNames: "chunks/[name]-[hash].js",
        assetFileNames: (asset) => {
          const name = asset.names?.[0] ?? "";
          return name.endsWith(".css") ? "styles.css" : "assets/[name]-[hash][extname]";
        },
      },
    },
  },
  server: {
    // `npm run dev` against a running `uvicorn` on :8000.
    proxy: { "/api": process.env.SATTSR_API_URL ?? "http://localhost:8000" },
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["src/test-setup.ts"],
  },
});
