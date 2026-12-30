/** Settings of the published site. Change them here, then publish again. */

/** Published as a test version: marked "Test", without advertisement spaces and hidden from search engines. */
const PUBLISH_AS_TEST = true;

/** The copy on a computer is never a test site. `npm run deploy` builds in the mode "live". */
export const isTestSite = (mode: string) => PUBLISH_AS_TEST && mode === "live";

/** Where testers report problems, such as a form or "mailto:" with an address. Empty hides the link. */
export const REPORT_URL = "https://github.com/duke54/mygameslist/issues";

/** Shown on the privacy page as a link. Empty leaves it out. */
export const CONTACT_URL = "https://github.com/duke54/mygameslist/issues";

/** Steam's terms ask for the country in which data is stored. Empty leaves it out. */
export const DATA_COUNTRY = "the United States";
