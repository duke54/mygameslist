// Prepares the site's database, and on a computer also its private settings file.
//   node scripts/setup.mjs            local copy
//   node scripts/setup.mjs --remote   the live database on Cloudflare
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const remote = process.argv.includes("--remote");
const PLACEHOLDER = "00000000-0000-4000-8000-000000000000";
const id = /DATABASE_ID = "([\w-]+)"/.exec(readFileSync("cloudflare.config.ts", "utf8"))?.[1];

if (!id || (remote && id === PLACEHOLDER)) {
  console.error("Set DATABASE_ID in cloudflare.config.ts first. The README explains how.");
  process.exit(1);
}

if (!remote && !existsSync(".dev.vars")) {
  writeFileSync(
    ".dev.vars",
    [
      "# Local settings. This file is ignored by Git and must stay private.",
      `SESSION_SECRET="${randomBytes(32).toString("hex")}"`,
      '# IsThereAnyDeal API key, used to import past prices. "off" works without it.',
      'ITAD_API_KEY="off"',
      "",
    ].join("\n"),
  );
  console.log("Created .dev.vars with a new session secret.");
}

// CI=1 answers the confirmation question, which would otherwise wait for a key press.
execSync(`npx cf d1 migrations apply ${id}${remote ? "" : " --local"}`, {
  stdio: "inherit",
  env: { ...process.env, CI: "1" },
});
