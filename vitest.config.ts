import { defineConfig } from "vitest/config";

// Tests run in plain Node and call the server's routes directly, so no plugins are needed.
export default defineConfig({ test: { include: ["test/**/*.test.ts"] } });
