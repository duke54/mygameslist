// The published copies of the site, listed in sites.json. Each has an address, a database and private keys of its own,
// so that several test versions can be online at the same time without touching each other.
import { readFileSync } from "node:fs";

/**
 * The editions that this code holds: the redesign, and the same site as a classic desktop program (see designOf in
 * src/client/site.ts). A site takes only the edition that sites.json names for it.
 */
export const EDITIONS = ["exploration1", "exploration2"];

/** Names that Vite uses for the copy on a computer. */
const TAKEN = ["development", "production", "test", "classic"];

/**
 * @typedef {{ worker: string, database: string, edition: string }} Site
 * @returns {Record<string, Site>}
 */
export const readSites = () => JSON.parse(readFileSync(new URL("../sites.json", import.meta.url), "utf8"));

/**
 * Finds the site to publish to, or says what stands in the way. Without a name it is the only site of these editions.
 * @param {Record<string, Site>} sites
 * @param {string | undefined} name
 * @returns {{ name: string, site: Site, problem?: undefined } | { problem: string, name?: undefined, site?: undefined }}
 */
export function chooseSite(sites, name, editions = EDITIONS) {
  const fitting = Object.keys(sites).filter((key) => editions.includes(sites[key].edition));
  if (!name) {
    if (fitting.length === 1) name = fitting[0];
    else return { problem: fitting.length ? `Name the site to publish to: ${fitting.map((key) => `npm run deploy ${key}`).join(" or ")}.` : `sites.json has no site for ${editions.join(" or ")}.` };
  }
  const site = Object.hasOwn(sites, name) ? sites[name] : undefined;
  if (!site) return { problem: `sites.json has no site "${name}". It lists: ${Object.keys(sites).join(", ")}.` };
  if (!/^[a-z][a-z0-9-]*$/.test(name) || TAKEN.includes(name)) return { problem: `"${name}" cannot be the name of a site. Small letters, digits and hyphens are allowed, except the words ${TAKEN.join(", ")}.` };
  if (!editions.includes(site.edition)) {
    return { problem: `Nothing was published. "${name}" (${site.worker}) keeps the edition "${site.edition}", and this folder holds ${editions.join(" and ")}. To replace it on purpose, change its edition in sites.json.` };
  }
  const twin = Object.keys(sites).find((key) => key !== name && (sites[key].worker === site.worker || (site.database && sites[key].database === site.database)));
  if (twin) return { problem: `"${name}" and "${twin}" share a worker or a database in sites.json. Each site needs its own.` };
  if (!site.database) {
    return { problem: `"${name}" has no database yet. Run: npx cf d1 create --name ${site.worker}\nThen copy the new ID into "database" of "${name}" in sites.json.` };
  }
  return { name, site };
}

/** The private keys of a site. Git ignores every file with this ending. */
export const keysFile = (name) => `.${name}.vars`;
