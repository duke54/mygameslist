/** Settings of the published site. Change them here, then publish again. */

/** Published as a test version: marked "Test", without advertisement spaces and hidden from search engines. */
const PUBLISH_AS_TEST = true;

/** Modes of the copy on a computer, which is never a test site. */
const LOCAL = ["development", "production", "test", "classic"];

/** `npm run deploy` builds in a mode with the name of the site in sites.json. */
export const isTestSite = (mode: string) => PUBLISH_AS_TEST && !LOCAL.includes(mode);

/** The two designs that this code holds: a modern workspace, and a desktop program of the nineties. */
export type Design = "workspace" | "classic";

/** The published sites with the classic design. On a computer it is the mode "classic". */
const CLASSIC = ["exploration2", "classic"];
export const designOf = (mode: string): Design => (CLASSIC.includes(mode) ? "classic" : "workspace");

/** Tells several test sites apart. The first one has no name of its own. */
export const testName = (mode: string) => (mode === "live" ? "Test" : `Test: ${mode}`);

/**
 * Where testers report problems, such as a form or "mailto:" with an address. Empty hides the link.
 * It is off during the tests, because the project's page on GitHub offers the whole code for download.
 */
export const REPORT_URL: string = "";

/** Shown on the privacy page as a link. Empty leaves it out. Off for the same reason; a site for everyone needs one. */
export const CONTACT_URL: string = "";

/** Steam's terms ask for the country in which data is stored. Empty leaves it out. */
export const DATA_COUNTRY = "the United States";
