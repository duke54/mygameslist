/** Settings of the published site. Change them here, then publish again. */

/** Published as a test version: marked "Test", without advertisement spaces and hidden from search engines. */
const PUBLISH_AS_TEST = true;

/** The copy on a computer is never a test site. `npm run deploy` builds in the mode "live". */
export const isTestSite = (mode: string) => PUBLISH_AS_TEST && mode === "live";

/**
 * Where testers report problems, such as a form or "mailto:" with an address. Empty hides the link.
 * It is off during the tests, because the project's page on GitHub offers the whole code for download.
 */
export const REPORT_URL: string = "";

/** Shown on the privacy page as a link. Empty leaves it out. Off for the same reason; a site for everyone needs one. */
export const CONTACT_URL: string = "";

/** Steam's terms ask for the country in which data is stored. Empty leaves it out. */
export const DATA_COUNTRY = "the United States";
