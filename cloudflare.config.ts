import { bindings, defineConfig, triggers } from "cf/config";

/** The database of the published site. `npx cf d1 create` makes one and prints its ID. */
export const LIVE_DATABASE_ID = "1e462486-d302-4da5-ab59-bb7e6264e90e";
/** Names the copy on a computer. Changing it starts that copy with an empty database. */
export const DATABASE_ID = "00000000-0000-4000-8000-000000000000";

export default defineConfig(({ mode }) => ({
  worker: {
    name: "mygameslist",
    compatibilityDate: "2026-12-01",
    entrypoint: "src/worker/index.ts",
    // Older versions stay out of reach.
    previewUrls: false,
    observability: { enabled: true },
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*", "/auth/*"],
    },
    // Hourly: checks the alerts, then refreshes prices for the tracked games that have waited longest.
    // Steam starts most sales on the hour, so an alert follows about 17 minutes later.
    triggers: [triggers.scheduled({ schedule: "17 * * * *" })],
    env: {
      DB: bindings.d1({ name: "mygameslist", id: mode === "live" ? LIVE_DATABASE_ID : DATABASE_ID }),
      SESSION_SECRET: bindings.secret(),
      ITAD_API_KEY: bindings.secret(),
      PUSH_KEYS: bindings.secret(),
      STEAM_API_KEY: bindings.secret(),
    },
  },
}));
