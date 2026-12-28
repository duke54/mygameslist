import { bindings, defineConfig, triggers } from "cf/config";

/**
 * Before the first deployment, run `npx cf d1 create` and put the new database's ID here.
 * Until then this placeholder names the local database.
 */
export const DATABASE_ID = "00000000-0000-4000-8000-000000000000";

export default defineConfig({
  worker: {
    name: "mygameslist",
    compatibilityDate: "2026-12-01",
    entrypoint: "src/worker/index.ts",
    observability: { enabled: true },
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*", "/auth/*"],
    },
    // Hourly: refreshes prices for the tracked games that have waited longest.
    triggers: [triggers.scheduled({ schedule: "17 * * * *" })],
    env: {
      DB: bindings.d1({ name: "mygameslist", id: DATABASE_ID }),
      SESSION_SECRET: bindings.secret(),
      ITAD_API_KEY: bindings.secret(),
    },
  },
});
