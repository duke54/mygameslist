import { CONTACT_URL, DATA_COUNTRY } from "../site";

/** The address of the privacy text by itself. On the site it opens in a window, from the foot of each page. */
export function Privacy() {
  return (
    <div className="page max-w-[760px]! py-12">
      <h1 className="mb-4 text-4xl">Privacy</h1>
      <PrivacyText />
    </div>
  );
}

export function PrivacyText() {
  return (
    <article className="[&_h2]:mt-7 [&_h2]:mb-2 [&_h2]:text-lg [&_li]:mt-1.5 [&_ul]:list-disc [&_ul]:pl-5">
      <p className="text-soft">Last updated 1 January 2027</p>

      <h2>Information from Steam</h2>
      <ul>
        <li>Signing in gives this site a public Steam ID, and the public name and picture that belong to it. The password is entered on Steam and never reaches this site.</li>
        <li>The public wishlist is requested from Steam while the site is in use. It is shown, not stored.</li>
        <li>While games from the guide wait for confirmation, the site compares them with the wishlist. Where the site has a Steam key, it also asks which games are in the Steam library. That list is not stored.</li>
      </ul>

      <h2>Information that is stored</h2>
      <ul>
        <li>The Steam ID, the date of the first sign-in, and the country used to show local prices.</li>
        <li>The profile: name, text, picture, colour and favourite games.</li>
        <li>Friends on this site, and the recommendations sent between them with their notes and answers.</li>
        <li>Folders, their names, icons and games, the games in the Collection, the filters saved as dynamic lists, and custom tags.</li>
        <li>Intentions: their titles and rules, the games in them, the day and the price when each game was placed there, and a price that is waited for.</li>
        <li>Questions to friends about getting a game together, with their notes and answers.</li>
        <li>Rounds of getting games that were started on this site: the folder's name, the games, their prices that day, whether they were on the wishlist, whether each was acquired, and the chosen time until a game counts as not acquired. The site never learns the final amount on Steam.</li>
        <li>Alerts on folders and the Collection, the reports they and the intentions produced in the last 90 days, quiet hours and the time zone they follow.</li>
        <li>For each device with notifications turned on, the delivery address and keys that its browser provides.</li>
        <li>
          A list of games with their prices over time. It is kept by country and has no link to any person.
        </li>
      </ul>

      <h2>Cookies</h2>
      <p>
        One cookie keeps a visitor signed in for up to 30 days. A second protects the sign-in step and expires within 10
        minutes. There are no advertising or tracking cookies. The browser also keeps the chosen
        look, layout and tabs, the place of the intentions, the parts of the page that are open, review languages, how often to ask Steam, and the wishlist's prices at the last visit on the device, and an unfinished round of the guide until the tab is closed.
      </p>

      <h2>Sharing</h2>
      <p>
        A folder or the Collection is private until its owner turns on a shared link. Anyone with that link can see the name and
        games, with those of the folders inside, but not the owner's Steam ID. Turning sharing off stops the link from working.
      </p>
      <p className="mt-3">
        Friends see each other's profile, the recommendations they exchange, and the games that one of them asks the other about. The name and picture are also visible to
        anyone who has the person's invitation link. Friends do not see the Steam ID, wishlist, folders, intentions or tags, and there
        is no public list of people. Names typed into the game search are sent to Steam.
      </p>
      <p className="mt-3">
        Steam receives the IDs of the games being viewed so that it can return prices, descriptions, news and
        user reviews. Reviewers' Steam IDs are neither shown nor stored. Artwork, videos and Steam profile pictures load directly
        from Steam's servers. If price history import is enabled, IsThereAnyDeal receives game IDs and a country, and
        nothing about the visitor.
      </p>
      <p className="mt-3">
        Opening the prices of a game asks a price service what it costs in other shops. This is either IsThereAnyDeal, as above, or
        CheapShark. CheapShark is asked directly by the browser, so it receives the game's ID and, as with any website, the
        visitor's internet address. The browser remembers which shops were turned off.
      </p>

      <p className="mt-3">
        A notification travels through the delivery service of the browser's maker, such as Google, Apple, Mozilla or
        Microsoft. Its content is encrypted, so only the receiving device can read it.
      </p>

      <h2>Browser extension</h2>
      <p>
        The optional extension receives a folder's name, games and prices when the games are sent to it. They stay in
        the browser and are erased when it closes. The extension cannot read Steam's pages or the Steam account.
      </p>

      <h2>Deleting information</h2>
      <p>
        The Account window has an option to delete stored data. It removes the Steam ID, profile, friends, recommendations in both directions, folders, dynamic lists, intentions, questions to friends, alerts, savings history, devices, shared links and custom
        tags immediately and permanently.
      </p>

      <h2>About this site</h2>
      <p>
        This site is provided as is, without any warranty. Prices can change at any time, and the price on Steam is the one that counts.
        It runs on servers of Cloudflare, which handles the network address of each visitor to deliver and protect the site.
        {DATA_COUNTRY && ` Stored information is kept in ${DATA_COUNTRY}.`}
      </p>
      {CONTACT_URL && (
        <p className="mt-3">
          Questions about privacy can be asked on{" "}
          <a href={CONTACT_URL} target="_blank" rel="noopener" className="underline hover:text-steam">
            the project's page on GitHub
          </a>
          . Everything written there is public, so private details should be left out.
        </p>
      )}
    </article>
  );
}
