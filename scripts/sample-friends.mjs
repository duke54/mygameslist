// Adds three imaginary friends, with recommendations, to everyone in the local copy of the site.
//   npm run sample-friends             add them
//   npm run sample-friends -- --remove take them away again
// It never touches the live database.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const read = (file) => readFileSync(file, "utf8");
const id = /const DATABASE_ID = "([\w-]+)"/.exec(read("cloudflare.config.ts"))[1];
const cf = `node_modules/cf/${JSON.parse(read("node_modules/cf/package.json")).bin.cf}`;
/** Runs statements on the local database. No shell is involved, so quotes are safe on every system. */
const run = (sql) => JSON.parse(execFileSync(process.execPath, [cf, "d1", "raw", id, "--local", "--sql", sql], { encoding: "utf8" }));

const now = Math.floor(Date.now() / 1000);
const day = 86_400;
const FRIENDS = [
  { key: "sample1", name: "Robin (sample)", about: "Mostly puzzles and short games.", picture: "ghost", color: "teal", favorites: [620, 367520, 504230] },
  { key: "sample2", name: "Kim (sample)", about: "Co-op on Friday evenings.", picture: "rocket", color: "amber", favorites: [548430, 1145360] },
  { key: "sample3", name: "Alex (sample)", about: "", picture: "sword", color: "rose", favorites: [1245620, 292030] },
];
// [friend, game, days ago, note]
const RECOMMENDATIONS = [
  ["sample1", 620, 1, "The co-op half is as good as the main story. Best played with someone new to it."],
  ["sample1", 367520, 3, "Hard at first, then impossible to put down."],
  ["sample1", 504230, 9, ""],
  ["sample2", 548430, 0, "Four places in the team, two still free."],
  ["sample2", 620, 2, "Seconded."],
  ["sample2", 1145360, 6, "One more run, every time."],
  ["sample3", 1145360, 4, ""],
  ["sample3", 292030, 12, "Start with the side stories."],
];
const quote = (text) => `'${text.replaceAll("'", "''")}'`;

// Removing first makes it safe to run this twice.
const statements = [
  "DELETE FROM recommendations WHERE from_id LIKE 'sample%' OR to_id LIKE 'sample%'",
  "DELETE FROM friendships WHERE steam_id LIKE 'sample%' OR friend_id LIKE 'sample%'",
  "DELETE FROM users WHERE steam_id LIKE 'sample%'",
];
const remove = process.argv.includes("--remove");
if (!remove) {
  for (const f of FRIENDS) {
    const key = quote(f.key);
    statements.push(
      `INSERT INTO users (steam_id, country, created_at, public_id, invite_code, name, about, picture, color, favorites)
       VALUES (${key}, 'US', ${now}, ${key}, ${key}, ${quote(f.name)}, ${quote(f.about)}, ${quote(f.picture)}, ${quote(f.color)}, '${JSON.stringify(f.favorites)}')`,
      `INSERT INTO friendships SELECT steam_id, ${key}, ${now} FROM users WHERE steam_id NOT LIKE 'sample%'`,
      `INSERT INTO friendships SELECT ${key}, steam_id, ${now} FROM users WHERE steam_id NOT LIKE 'sample%'`,
    );
  }
  for (const [from, appid, days, note] of RECOMMENDATIONS) {
    statements.push(
      `INSERT INTO recommendations (to_id, from_id, appid, note, created_at)
       SELECT steam_id, ${quote(from)}, ${appid}, ${quote(note)}, ${now - days * day} FROM users WHERE steam_id NOT LIKE 'sample%'`,
    );
  }
}
const people = run("SELECT COUNT(*) FROM users WHERE steam_id NOT LIKE 'sample%'")[0].results.rows[0][0];
if (!remove && people === 0) {
  console.error("Sign in to the site once, then run this again.");
  process.exit(1);
}
run(statements.join(";\n"));
console.log(remove ? "The sample friends were removed." : "Three sample friends were added. Reload the site to see them.");
