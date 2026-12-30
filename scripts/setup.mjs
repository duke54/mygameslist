// Prepares the site's database, and on a computer also its private settings file.
//   node scripts/setup.mjs            local copy
//   node scripts/setup.mjs --remote   the live database on Cloudflare
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { newPushKeys } from "./push-keys.mjs";

const remote = process.argv.includes("--remote");
const name = remote ? "LIVE_DATABASE_ID" : "DATABASE_ID";
const id = new RegExp(`const ${name} = "([\\w-]+)"`).exec(readFileSync("cloudflare.config.ts", "utf8"))?.[1];

if (!id) {
  console.error(`Set ${name} in cloudflare.config.ts first. The README explains how.`);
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

if (!remote && !/^PUSH_KEYS=/m.test(readFileSync(".dev.vars", "utf8"))) {
  appendFileSync(".dev.vars", `\n# Signs notifications. Changing it means turning them on again on every device.\nPUSH_KEYS="${newPushKeys()}"\n`);
  console.log("Added keys for notifications to .dev.vars.");
}

if (!remote && !/^STEAM_API_KEY=/m.test(readFileSync(".dev.vars", "utf8"))) {
  appendFileSync(".dev.vars", '\n# Steam Web API key, used to check which games were bought. "off" works without it.\nSTEAM_API_KEY="off"\n');
}

// The published site has keys of its own. They are sent to Cloudflare by `npm run deploy`.
if (remote && !existsSync(".live.vars")) {
  writeFileSync(
    ".live.vars",
    [
      "# Private keys of the published site. This file is ignored by Git and must stay private.",
      "# Changing SESSION_SECRET signs everyone out. Changing PUSH_KEYS ends all notifications.",
      `SESSION_SECRET="${randomBytes(32).toString("hex")}"`,
      `PUSH_KEYS="${newPushKeys()}"`,
      '# Optional keys. "off" works without them.',
      'ITAD_API_KEY="off"',
      'STEAM_API_KEY="off"',
      "",
    ].join("\n"),
    { mode: 0o600 },
  );
  console.log("Created .live.vars with new keys for the published site.");
}

// CI=1 answers the confirmation question, which would otherwise wait for a key press.
execSync(`npx cf d1 migrations apply ${id}${remote ? "" : " --local"}`, {
  stdio: "inherit",
  env: { ...process.env, CI: "1" },
});
