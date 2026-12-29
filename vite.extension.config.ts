import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type BuildOptions } from "vite";

const panel: BuildOptions = {
  emptyOutDir: true,
  modulePreload: false,
  rollupOptions: {
    input: { panel: "src/extension/panel.html", background: "src/extension/background.ts" },
    output: { entryFileNames: "[name].js" },
  },
};

/** Browsers load a script for web pages as one plain file, so it is built alone and imports nothing. */
const site: BuildOptions = {
  emptyOutDir: false,
  copyPublicDir: false,
  rollupOptions: {
    input: "src/extension/site.ts",
    output: { entryFileNames: "site.js", format: "iife" },
  },
};

/** Builds the browser extension in src/extension into dist/extension. `npm run extension` runs both parts. */
export default defineConfig(({ mode }) => ({
  root: "src/extension",
  base: "./",
  plugins: [react(), tailwindcss()],
  build: { outDir: "../../dist/extension", target: "chrome116", ...(mode === "site" ? site : panel) },
}));
