import { describe, expect, it } from "vitest";
import { chooseSite, EDITIONS, readSites } from "../../scripts/sites.mjs";
import { designOf, isTestSite } from "../../src/client/site";

const ID = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

describe("several published sites", () => {
  const sites = {
    live: { worker: "games", database: ID, edition: "first" },
    redesign: { worker: "games-redesign", database: OTHER, edition: "redesign" },
  };

  it("publishes to the site of its own edition", () => {
    expect(chooseSite(sites, undefined, ["redesign"])).toEqual({ name: "redesign", site: sites.redesign });
    expect(chooseSite(sites, "redesign", ["redesign"])).toMatchObject({ name: "redesign" });
  });

  it("never replaces a site of another edition", () => {
    expect(chooseSite(sites, "live", ["redesign"])).toMatchObject({ problem: expect.stringContaining("Nothing was published") });
  });

  it("asks for a name when several sites fit", () => {
    const more = { ...sites, second: { worker: "games-second", database: ID.replaceAll("1", "3"), edition: "redesign" } };
    expect(chooseSite(more, undefined, ["redesign"])).toMatchObject({ problem: expect.stringContaining("npm run deploy second") });
    expect(chooseSite(more, "second", ["redesign"])).toMatchObject({ name: "second" });
  });

  it("refuses sites without a database, with a shared one, or with an unusable name", () => {
    expect(chooseSite({ a: { ...sites.redesign, database: "" } }, "a", ["redesign"])).toMatchObject({ problem: expect.stringContaining("d1 create") });
    expect(chooseSite({ ...sites, a: { ...sites.redesign, worker: "a", database: ID } }, "a", ["redesign"])).toMatchObject({ problem: expect.stringContaining("share") });
    expect(chooseSite({ production: sites.redesign }, "production", ["redesign"])).toMatchObject({ problem: expect.stringContaining("cannot be the name") });
    expect(chooseSite(sites, "elsewhere", ["redesign"])).toMatchObject({ problem: expect.stringContaining("no site") });
  });

  it("keeps the first test site out of reach of this code", () => {
    const real = readSites();
    expect(real.live).toMatchObject({ worker: "mygameslist", database: "1e462486-d302-4da5-ab59-bb7e6264e90e" });
    expect(EDITIONS).not.toContain(real.live!.edition);
    expect("problem" in chooseSite(real, "live")).toBe(true);
  });

  it("gives each site the design that belongs to its name", () => {
    expect(["exploration1", "production", "development"].map(designOf)).toEqual(["workspace", "workspace", "workspace"]);
    expect(["exploration2", "classic"].map(designOf)).toEqual(["classic", "classic"]);
  });

  it("marks every published site as a test, and never the copy on a computer", () => {
    expect(["live", "redesign"].every(isTestSite)).toBe(true);
    expect(["production", "development", "classic"].some(isTestSite)).toBe(false);
  });
});
