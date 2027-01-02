// Publishes the site.
//   npm run deploy             to the only site of this edition
//   npm run deploy exploration1    to the site of that name in sites.json
import { execSync } from "node:child_process";
import { chooseSite, keysFile, readSites } from "./sites.mjs";

const choice = chooseSite(readSites(), process.argv[2]);
if ("problem" in choice) {
  console.error(choice.problem);
  process.exit(1);
}
const { name, site } = choice;
console.log(`Publishing to "${name}" (${site.worker}).`);
const steps = ["npm run typecheck", "npm test", `node scripts/setup.mjs --remote ${name}`, `npx cf deploy --mode ${name} --secrets-file ${keysFile(name)}`];
for (const step of steps) {
  try {
    execSync(step, { stdio: "inherit" });
  } catch {
    console.error(`\nStopped at: ${step}`);
    process.exit(1);
  }
}
