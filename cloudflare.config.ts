import { bindings, defineConfig, triggers } from "cf/config";
import sites from "./sites.json" with { type: "json" };

/** The published copies. `npm run deploy` names one of them as the mode. */
const SITES: Record<string, { worker: string; database: string }> = sites;
/** Names the copy on a computer. Changing it starts that copy with an empty database. */
export const DATABASE_ID = "00000000-0000-4000-8000-000000000000";

export default defineConfig(({ mode }) => ({
  worker: {
    name: SITES[mode ?? ""]?.worker ?? "mygameslist",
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
      DB: bindings.d1({ name: SITES[mode ?? ""]?.worker ?? "mygameslist", id: SITES[mode ?? ""]?.database ?? DATABASE_ID }),
      SESSION_SECRET: bindings.secret(),
      ITAD_API_KEY: bindings.secret(),
      PUSH_KEYS: bindings.secret(),
      STEAM_API_KEY: bindings.secret(),
    },
  },
}));
