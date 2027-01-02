# My Games List

A website that turns a Steam wishlist into a plan, in three steps:

1. **Sort** the wishlist into folders and dynamic lists by what the games are.
2. **Decide** on an intention for each game, such as "Get first" or "Wait for a lower price".
3. **Get** the games on Steam with a guide: at once, together with friends, or when the price is low enough.

## What it does

- Signs in through Steam and loads the public wishlist with prices, discounts, reviews and tags.
- Sorts by discount, price, Steam rank, user reviews, release date, sale end, and lowest price since the last sale, in the last year or ever.
- Shows a game's whole page in a window above the list: videos, images, description, user reviews, price history, news, editions, add-ons, achievements and system requirements. A small panel leads through its discussions and guides on Steam and back.
- Filters in a column beside the list, with the menus of Steam's own search: price, tags, types, number of players, features, controllers, accessibility, Steam Deck, VR, operating system and languages. Added to these are custom tags, discount, lowest price, review score, release status, folders and friends' recommendations.
- Saves filters as dynamic lists, which always hold the games that meet them.
- Opens every list with a header of one line, which unfolds into tabs, such as sales, price drops since the last visit, upcoming releases, friends and budget. Tabs can be added, removed and put in another order.
- Keeps what a person intends to do with a game apart from its folder: intentions are a second set of folders beside the first. Each opens in the list like any other folder, and adds tools that carry the intention out, such as asking friends. A game can be in a folder of both sets at the same time.
- Asks friends whether they would get a game too, and reports when a price is low enough.
- Shows games as a list with sortable columns, covers, rows, cards or chips, each in a full or compact size.
- Has a light and a dark look, and an "Inventory" look in the style of a role-playing game.
- Splits the list into sections, such as price ranges or Steam tags. A menu of the section titles leads to each of them, and any section can be saved as a folder.
- Works like a desktop program. Each game is on the wishlist or in one folder at a time, and folders can lie inside folders. Games are dragged from folder to folder, several at once after drawing a box around them.
- Gathers games in a "Collection", a dotted box directly above the games of every list, before anything is decided about them. Everything that can be done with a folder can be done with these games at once.
- Gives each person a profile with a picture, colour, short text and favourite games.
- Connects friends through an invitation link. Games can be recommended to several friends at once, with a note.
- Sorts, filters and splits recommended games by the friend who recommended them.
- Watches a folder and reports when its total falls to an amount, enough of its games are on sale, a game reaches its lowest price since a chosen date, or a sale is about to end. Reports appear on the Alerts page and, where turned on, as notifications.
- Plans a budget: for a given amount, picks the best set of games by wishlist rank, reviews, savings or number of games.
- Gives each folder a page with a total price, links to Steam and its app, and an optional shared link.
- Leads through a folder on Steam one game at a time, with a small panel that floats above the Steam page. The panel shows the standard price, the expected price and the savings of each game and of the whole folder.
- Keeps a history of the games acquired, with the money saved on each game, on each folder and in total.
- Shows the price history of a game as a chart, and today's price in other shops such as Epic Games Store and GOG. A click on any price opens both.
- Records prices over time. Past prices can be imported from IsThereAnyDeal with an API key.

## Run it on a computer

Requires [Node.js](https://nodejs.org/) 22 or newer.

```
npm install
npm run dev
```

Then open the address that is printed, normally <http://localhost:5173>. No Steam API key is needed. The first run creates a local database and a private settings file, `.dev.vars`.

The Steam wishlist must be visible: in the Steam privacy settings, "Game details" must be "Public".

### Import past prices (optional)

Without a key, price history starts on the day a game is first loaded. To import older prices, register an app with [IsThereAnyDeal](https://docs.isthereanydeal.com/), then put its API key in `.dev.vars` as `ITAD_API_KEY` and restart. On 29 December 2026 its documentation reported that new registrations were paused, with a restart expected in early 2027. Keys that exist already keep working.

### Prices in other shops

| | CheapShark | IsThereAnyDeal |
| --- | --- | --- |
| Used | Without a key | When `ITAD_API_KEY` is set |
| Currency | US dollars only | That of the visitor's country |
| Past prices of other shops | Lowest price ever | Full history of Epic Games Store, GOG and Humble Store, drawn in the chart |
| Asked by | The visitor's browser, one game at a time | The server |
| Rules | Shops must be opened through its links. The site may not use its own affiliate links for these shops. Advertisements are allowed. | Its documentation does not mention advertisements. Ask before showing them. |

[CheapShark](https://apidocs.cheapshark.com/) can block sites that collect its prices in bulk. Because of this, other shops are asked only when the prices of one game are opened, and a list cannot be sorted by them. The code is in `src/client/lib/shops.ts` and `src/worker/shops.ts`.

### Check the Steam library (optional)

Without a key, a game counts as acquired once it has left the Steam wishlist. With a [Steam Web API key](https://steamcommunity.com/dev/apikey) in `.dev.vars` as `STEAM_API_KEY`, the site also asks Steam which games are owned, which is more certain. The key is private: it belongs in `.dev.vars` only.

### Try the friend features alone

`npm run sample-friends` adds three imaginary friends, with recommendations, to the local copy. Sign in to the site once before running it. `npm run sample-friends -- --remove` takes them away again.

Real friends need an address that they can reach: the home network address described below, or the published site.

### Sale alerts

Prices for watched folders are checked once an hour, and only while the site is running. On a computer, the first check comes about a minute after the start. A folder is reported at most once a day.

Notifications can be turned on under "Alerts". Browsers allow them only at `localhost` or a secure (`https`) address:

| Address | Reports on the Alerts page | Notifications |
| --- | --- | --- |
| `http://localhost:5173`, on the computer itself | Yes | Yes |
| The home network address, on a phone | Yes | No |
| The published site | Yes | Yes. An iPhone or iPad needs iOS 16.4 or newer and the site added to the Home Screen |

The keys that sign notifications are made on the first run and kept in `.dev.vars` as `PUSH_KEYS`.

## View it on a phone

With the phone on the same home network as the computer:

1. Stop the site if it is running (Ctrl+C), then run `npm run phone`.
2. On the phone, open the "Network" address that is printed, such as `http://192.168.1.20:5173`. If several are printed, the one that starts with the same numbers as the phone's own address is correct.
3. Optional: add the page to the phone's home screen from the browser menu.

The computer can use the site at the same time at <http://localhost:5173>, with the same folders and tags. Any device on the home network can open the page while this runs, so use it on trusted networks only. If the phone cannot connect, check that the firewall allows Node.js on private networks and that a VPN is not blocking local devices.

This command shows a finished copy of the site. After changing the code, run it again.

## Folders, intentions, tags and dynamic lists

| | What it is for | Games |
| --- | --- | --- |
| Folder | The place where a game is kept. Up to five levels of folders inside folders. | Each game is in one folder, or in none and then under "Unsorted games" |
| Intention | What to do with a game. See the next section. | A game can have one, and keeps its folder and tags |
| Tag | What a game is like. A new one can be made under "New tag, manage tags" or by dropping games on the header. Tags named "Mechanic: stealth" and "Mechanic: puzzle" are shown under the heading "Mechanic". | A game can have many |
| Dynamic list | A saved search, defined by its filters only | Worked out whenever the page is open |

All folders lie inside the wishlist, which has two fixed entries at the top of the left column. They cannot be moved, renamed or deleted:

- "Wishlist" (`/`) is the top of the tree. It lists every game of the Steam wishlist, in whatever folder it is.
- "Unsorted games" (`/unsorted`), the first entry inside it, lists only the games that are in no folder. Dropping a game there takes it out of its folder.

Every folder has a name of its own. A name that exists already, in whatever case, is refused, and the window for moving games offers the existing folder instead. A folder can carry one of more than 200 icons in nine colours, chosen in its menu. They are listed by section in `src/client/components/IconSet.tsx`, where more can be added.

There are no separate categories. A folder at the top level does the work of one that a game belongs to, and a tag heading the work of one that several games share.

Everything done with a folder includes the folders inside it: totals, alerts, shared links, recommendations and the guide. A game leaves its folder when it is moved, or once it is confirmed as acquired. Deleting a folder moves its games and the folders inside it up one level.

Filters decide what a list contains, and sorting only the order in which it is read. Several tags, features, players or accessibility choices must all match. One match is enough among types, operating systems, languages and Deck results. This is how Steam's search combines them. The minus sign beside a tag leaves its games out. Steam does not tell other sites which items a person ignores, so that filter is missing. The names and numbers of Steam's features are in `src/client/lib/facets.ts`.

The filters have two sections. "Your Filters" comes first and holds what the person has made here: own tags, intentions, folders, and recommendations of friends. "Game Filters" holds the facts about the games themselves.

"Save filters as dynamic list" is at the top of the filters. "New dynamic list" in the left column opens a window with a name and every filter. The games of such a list join and leave by themselves and stay in the folders they are in. Games cannot be dropped on a dynamic list, but can be dragged from it to a folder. Alerts and shared links are for normal folders only.

"Lowest price" sets what a price is compared with:

- **Since last sale**: the lowest price from the start of the last sale that has ended until now. A sale that is running is therefore compared with the one before it.
- **In the last year**: the lowest price of the last 365 days.
- **Ever**: the lowest price on record.

A game takes part once more than one price is on record for it. Without imported prices, that is after its price has changed for the first time.

The top of a list stays in place while the list scrolls below it: the name with its prices, the Collection, the sorting, the line with "Select all", the section titles and the column titles. Each part reports its height (`src/client/lib/stack.ts`), and `theme.css` adds them up. On phones and in low windows only the line with "Select all", the section titles and the column titles stay.

## Intentions

Folders say what games are, and intentions say what happens to them. The two are kept apart: an intention stands outside all folders, and a game that gets one still belongs to its folder and keeps its tags.

Everyone starts with four areas. Their titles, order and number can be changed, and an area of one's own can be added. Each follows one of these rules:

| Rule | First title | What the site does |
| --- | --- | --- |
| Get now | Get first | The guide opens each game on Steam, one after the other |
| Get with friends | Get with friends | Friends are asked, and answer on their Friends page: confirm, later, decline, or already in the library. An answer is reported. A game is ready once one of them has confirmed |
| Wait for a lower price | Wait for a lower price | Prices are checked every hour. A message follows once the price is below that of the day of placing, at a chosen discount, or at an amount set for that game. An even lower price is reported again |
| Decide later | Not sure yet | Nothing. The games only stay together |

A game is given an intention by dragging it onto the bar, with "Decide…" in its row, with "Intention" for several selected games, or in the game's window. Games that were acquired leave their intention. Lists can be filtered and split by intention.

The folders and the intentions are two structures of the same kind, side by side. Every game is somewhere in both: in a folder or on the wishlist, and in an intention or in none. Games without an intention have no list of their own there, because the lists of the first structure show them. The intention belongs to the folder, not to the game: choosing one for a game in the column "Intention" puts the game into that folder.

An intention opens in the list with a click on its name, in the left column, in the bar, or in the panel. It has the same header, sorting, sections, filters and actions as any folder. Its name comes with a few words on what the intention does, and the same line has the tools for it, such as "Ask friends". New tools belong there: `actions` in `src/client/pages/IntentionPage.tsx`.

A game that has an intention is not shown in the list of its folder, so that the list holds what is still to be decided. It still belongs there: it counts in the number, total, alerts and shared link of its folder. It is back in its list as soon as it is taken out, by dragging it onto the list, with "Clear" for a whole intention, or by choosing "No intention yet". The header of the intentions panel, open or closed, says how many games of the list on the page are placed and can show them. They also appear when an intention is chosen in the filters, and when a list is split by intention. The rule is `onScreen` in `src/client/lib/games.ts`.

The bar at the bottom of the page takes games in from every list. "Intentions" in the bar, or "Panel" in the left column, slides open a panel with all of them side by side. "View" can leave the bar out. On phones the panel has a button at the bottom of the screen, and the intentions appear as places to drop a game while it is dragged.

The rules are in `src/shared/intentions.ts` and `src/worker/intentions.ts`.

## The Collection

The Collection is for everyone who wants to follow a hunch first and organize later, or never. Games are dragged into a dotted box that stands directly above the line with "Select all" of every list of games, without a folder or an intention to choose. It is neither of these two, so it is not listed among them. There is one Collection, the same on every list and on every device of the person.

- The box shows a picture of each game, and the number and the total price of all. Folded, it is one line, which takes games in as well. It stays in view while the list scrolls. In small windows only the folded line does.
- Gathering decides nothing: a game keeps its folder, its tags and its intention. Like games with an intention it is not shown in lists, and "… placed, show" in the box shows those that belong to the list on the page.
- A decision ends it: a game that is moved to a folder or is given an intention leaves the Collection. "Undo" puts it back. Every action leads to one of the two, so that gathered games end up in the structure without any knowledge of it:

| Action | Where the games go |
| --- | --- |
| Get games | The intention "Get first". Games that Steam does not offer yet stay |
| Move to folder, Give an intention | The chosen one |
| Share | A new folder, such as "5 Shared with Friends". "Create a link" is off until the folder is saved |
| Recommend | A new folder, such as "5 Recommended to Friends", before it is sent |
| Ask friends | The intention "Get with friends" |
| Set alert, for each game | The intention "Wait for a lower price", with any lower price or the lowest recorded one |
| Set alert, for all together | A new folder, such as "5 Watched for a Low Total", before the alert is saved |

The exceptions stand last in the menu, after a line: "Open all store pages", "Tag", "… placed, show" and "Empty the Collection". An intention of that kind that was removed is made again. The suggested names can be changed (`src/client/components/SaveFolder.tsx`). "Move to folder" opens one window for both ways: a new folder, with a suggested name and its place, or an existing one from a drop-down (`src/client/components/MoveDialog.tsx`). "Move to" for selected games and "Save section as folder" use the same window. An alert or a link that was set on the Collection itself before this rule can still be changed there.

It is stored as a row of its own kind in the table of the folders (`collection` in `migrations/0011_collection.sql`), so that alerts and shared links need no second way. `listGroups` in `src/worker/store.ts` leaves it out. Earlier versions kept it in the browser; such a Collection moves into the account at the next visit. The box is `src/client/components/CollectionBox.tsx`.

## Selecting and moving games

| Action | Mouse and keyboard | Phone |
| --- | --- | --- |
| Select a game | Click its image or background | Tap its image or background |
| Open its details | Click its title | Tap its title |
| Select several | Drag a box, or Shift-click the last one | Tap each one |
| Select several folders | Drag a box, "Select" above the folders, or Ctrl-click and Shift-click | "Select folders", then tap each one |
| Select all, or none | Ctrl+A, Escape | "Select all", the X in the bar |
| Move games | Drag one of them onto a folder, or "Move to…" | Press and hold, then drag, or "Move to…" |
| Give an intention | Drag them onto one, "Decide…" in the list, or "Intention" | Press and hold, then drag, "Decide…", or "Intention" |
| Gather games in the Collection | Drag them onto its box, or "Collect" | Press and hold, then drag, or "Collect" |
| Tag games | Drag them onto a tag in the header, drag the tag onto a game, or "Tag" | Press and hold a tag, then drag, or "Tag" |
| Change the order of folders | Drag a folder between two others, or Alt with the up and down keys | Press and hold, then drag |
| Put a folder inside another | Drag it onto the other, or Alt with the right key. Alt with the left key takes it out | "Move into a folder" in its menu |

A box starts on empty parts of the page and on the background of a game. Dragging from a game's image or title moves the game instead. With Shift or Ctrl held down, a box can start anywhere.

In the column of folders, a box starts beside the text of a folder or on the empty page around the column. Dragging the icon or the text moves the folder, together with the other selected ones. After "Select", a box starts on every folder that is not selected. A box also selects the folders in the header and in the list. One that touches both games and folders selects the games.

The actions for selected games appear only while games are selected, in a bar at the bottom like the one for selected folders. "View" can put them in a line above the column names instead. Phones always have the bar.

The games of selected folders can be opened on Steam in one go. The folders can also be moved into another folder, merged, given an icon, recommended or deleted together. A tag that is dropped on a selected game goes to every selected one.

Games dropped on "New folder" start a folder called "New folder 1", "New folder 2" and so on, which can be renamed on its page. A move can be undone for ten seconds.

## The tabs of the header

| Tab | Contents |
| --- | --- |
| Overview | The most important numbers of the open list |
| Folders | All folders, to open or to drop games on |
| Unsorted | The newest games without a folder, and ideas for folders from their Steam tags |
| Sales | Sales that end soon and the largest discounts |
| Price drops | Games that have become cheaper since the last visit with this browser. A visit ends after an hour without the site. |
| Upcoming | Games that are not out yet, the next one first |
| Alerts | Watched folders and the newest reports |
| My tags | Custom tags, to filter by, to drop games on, or to drag onto games |
| Friends | Recommendations, answers and new friends |
| Budget | The best set of games for an amount |
| Savings | The money saved so far |

"Edit" at the end of the row shows the disabled tabs below it. Tabs can be dragged between the two areas and into another order. "Done" keeps the changes in the browser, and "Cancel" or Escape drops them. The names and order are in `src/client/lib/headerTabs.ts`.

## The page of a game

A click on a game's title opens its page above the list. The list keeps its place, filters and selection, and the arrows at the top leaf through its games. The window is an entry in the browser's history, so the Back button of a phone closes it. It is loaded only when it is opened.

| Tab | Contents | Source |
| --- | --- | --- |
| Overview | Videos, images, description, price, intention and moving | `IStoreBrowseService/GetItems` |
| Overview, at the bottom | User reviews with Steam's filters | `IUserReviewsService/GetAppReviews` |
| Prices | Price history and other shops | See above |
| News | Announcements and update notes by the developer | `ISteamNews/GetNewsForApp` |
| Details | Editions, add-ons, achievements, system requirements, features, languages, age rating, press reviews | The same, `IPlayerService/GetGameAchievements` and `appdetails` |
| Community | Discussions, guides, community hub, players' pictures and videos, workshop, curators | Steam's own pages |

- Reviews load when the reader comes near them. "Summary" shows the most helpful ones beside the newest ones. All filters are Steam's own, and `src/client/lib/reviewChoices.ts` holds their names. The chosen languages, display and helpfulness setting are kept in the browser. Steam's helpfulness system moves jokes and one-word reviews to the end; it works for the "Most helpful" order only.
- Reviewers' names and pictures are not part of the answer, and their Steam IDs are left out. Rating a review is possible on Steam only.
- System requirements, add-ons and press reviews come only from `store.steampowered.com/api/appdetails`, which Steam does not document and which allows few requests. The page works without it.
- No official way to read Steam's discussions from another site was found, and Steam forbids showing its pages in a frame. A floating panel therefore moves one Steam tab from page to page and leads back to the site. It works like the guide for folders and shares its Steam tab. Browsers without floating panels open Steam in a window beside the site, and phones open a new tab.
- Images and videos that a developer marks as not suitable for all ages appear only on request. For games with adult-only content they are left to Steam.
- Steam's texts are never put into the page as HTML. `src/client/lib/richText.ts` turns them into a small tree, and loads pictures only from Steam's servers.
- Videos are HLS streams. The library for them (hls.js) loads when a video is started.
- Descriptions, pictures and videos belong to the games' publishers. Ask Valve before advertisements are shown beside them.

## Getting the games of a folder

"Get 12 games" on a folder page, with the number of games that Steam offers at the moment, opens a small panel that stays above other windows. Its first button opens the first game on Steam. The panel shows the current game, its standard and expected price, the savings, the running total and the games still to come. The person presses Steam's own Add to Cart button, then "Added, continue" in the panel, and the same Steam tab moves to the next game. The last step opens the Steam cart.

"Return to site" closes the panel and shows the site, where "Continue getting games" goes on. The X of the floating window does the same. Browsers do not let a site come to the front after that X, unless a button in the panel was pressed just before. In that case the site closes its Steam tab, which has the same effect. Steam keeps its cart, and going on opens the tab again. After the last game the Steam tab stays open, because the last step may be under way there.

Steam does not allow its pages inside another site, so Steam always has its own tab. The site cannot see that tab or press anything in it: progress follows the answers given in the panel, and the cart is the final check.

| Browser | What appears |
| --- | --- |
| Chrome, Edge, Brave and recent Firefox on a computer | A floating panel. It needs `https` or `localhost`. |
| Other browsers on a computer | The panel on the left of this site, with Steam in a window beside it |
| Phones and tablets | The panel on this site. Each game opens in a new tab. |

### All store pages at once

"Open all store pages" opens a tab for each game. Browsers allow a site one new tab for each click, unless pop-ups are allowed for it. When the browser stops the others, a window explains how to allow them and offers the remaining pages. More than 10 pages are opened only after a question, and at most 15 with one click. Both numbers are at the top of `src/client/lib/useBuying.ts`.

### Savings

Starting the guide notes Steam's prices for the folder at that moment. This covers the panel, the extension and "Open all store pages". The Savings page then shows each game as one of these:

| State | When |
| --- | --- |
| Waiting | The guide was started, and Steam gives no sign yet. Games skipped in the panel are left out. |
| Acquired | The game was on the wishlist and has left it, or it is in the Steam library (with a key). |
| Not acquired | The game is still on the wishlist after one hour, or there was no sign for 30 days. The time can be changed to 6, 12 or 24 hours or three days on the Savings page. |

One look at the wishlist is enough to count a game as acquired. A game that is still there proves less, because Steam's cart may be completed later. It therefore counts as acquired after all when it leaves the wishlist within three days.

Steam is asked when the site is opened, on return to the tab, and with "Check now". While the site stays open, it asks every 2 minutes in the first 15 minutes after the guide was started, every 10 minutes for two hours, and then every hour. Without a waiting game, the wishlist and prices are read again every hour. The Savings page changes this to 6, 12 or 24 hours, or to the opening of the site only. The times are in `src/client/lib/refresh.ts`.

Steam's [terms](https://steamcommunity.com/dev/apiterms) allow 100,000 calls a day for each key. One look at a wishlist is one call and needs no key; no published limit for calls without a key was found. A private or empty wishlist decides nothing. Every answer can be corrected by hand, for example after a refund. The rules are in `src/worker/purchases.ts`.

Amounts are Steam's prices at the start of the guide, not a receipt. Steam does not share its account history with other sites, so games acquired before joining cannot be included.

### Browser extension (optional)

The same guide also exists as an extension for Chrome, Edge and Brave on a computer, where it opens in the browser's side panel. "Get games with the extension" appears on folder pages once it is installed. The extension has no access to Steam's pages, and works on `http://localhost:5173` only.

1. `npm run extension`
2. Open `chrome://extensions` (`brave://extensions` in Brave) and turn on Developer mode.
3. Choose "Load unpacked" and select the `dist/extension` folder.
4. Reload the site.

After an update, run `npm run extension` again, press the reload button on the extension's card, then reload the site. The addresses where the extension works are listed under `matches` in `src/extension/public/manifest.json`. Add the site's own address there once it is published.

## Change the look

"View" in the menu bar holds the choice between "Same as the browser", light, dark and "Inventory". It is kept in the browser. The first one is where every visitor starts: the site follows the light or dark setting of the browser and, where the browser has none of its own, that of the device. It changes at once when either changes. All of them share one layout and differ in the values of `theme.css` only.

| To change | Edit |
| --- | --- |
| Colours, fonts, corners of each look | `src/client/theme.css`, `src/client/fonts.ts` |
| The list of looks | `src/client/lib/theme.ts`, `public/theme.js` |
| Profile pictures and colours to choose from | `src/client/components/Person.tsx`, `src/shared/types.ts` |
| Advertisement spaces: sizes, or turning them off | `src/client/ads.ts` |

### Two designs

The same code holds two designs. Each published site has one of them, which is settled when the site is built.

| Design | Sites | On a computer |
| --- | --- | --- |
| Workspace: menu bar, columns, panels | `exploration1` | `npm run phone` |
| Classic: a desktop program of the nineties | `exploration2` | `npm run phone:exploration2` |

The classic design has a window with a title bar and a menu bar on a teal desktop, and a frame around each part of the left column. The button in the title bar lets the window fill the screen. The underlined letters of the menu bar work as the browser's access keys, such as Alt and F in Chrome on Windows. Phones show the title bar, and four large keys at the bottom. It has a light and a dark look, and no "Inventory".

The header of a list is short in both: the description of an intention stands beside its title, or below it where the prices leave too little room, and on large windows one line holds "Select all", the sorting, the totals and the list style.

Both have the same elements in the same places, and differ in style only. The one exception is "File", the first menu of every desktop program, which holds everything new and the account. Menus list their entries in the order of the left column. A change to one applies to the other as well. Each button stands in the column that it acts on, such as "Filters" above the filters.

Features, data and wording are the same in both, and both use the same database on a computer. `designOf` in `src/client/site.ts` decides which site has which design. The classic one is in `src/client/classic.css` and `src/client/components/classic`.

### Wording

Nothing is sold on this site. Games are acquired on Steam. The site therefore speaks of "getting" games, never of buying, and shows no cart, except among the icons that a folder can have. `test/client/wording.test.ts` checks this in all visible texts.

## Project layout

| Folder | Contents |
| --- | --- |
| `src/client` | The pages, built with React and Tailwind CSS |
| `src/worker` | The server, a Cloudflare Worker: sign-in, Steam data, folders, friends, price history, intentions, alerts, savings |
| `src/extension` | The optional browser extension |
| `src/shared` | Types and limits used by all of them |
| `migrations` | Database structure (Cloudflare D1) |
| `test` | Tests, run with `npm test` |

## Publish it

A free Cloudflare account is enough to start. Several copies of the site can be online at the same time, each with its own address, database and private keys. This is how a new version is tested without touching an older one. `sites.json` lists them:

| Name | Address begins with | Holds |
| --- | --- | --- |
| `live` | `mygameslist` | The first design. It stays as it is. |
| `exploration1` | `mygameslist-exploration1` | This version, in the workspace design |
| `exploration2` | `mygameslist-exploration2` | This version, in the classic design |

Each site names the edition that it takes, and `scripts/sites.mjs` names the editions that this folder holds. A site of another edition refuses the publication, so a new version cannot replace the first site by mistake.

For a new site:

1. `npx cf auth login`
2. `npx cf d1 create --name mygameslist-exploration1`, then copy the new ID into `database` of that site in `sites.json`.
3. `npm run deploy exploration1`

The last command runs all checks, prepares the site's database, and publishes. Run it again for every update. A new site starts empty: accounts, folders and tags are not shared between sites, and neither is the database on the computer. If the site is running on the computer at that moment, restart it afterwards with `npm run phone`.

To keep updating the first site as well, keep its version in a folder of its own and publish from there. To add another site, add a line to `sites.json`. Its name also goes into `designOf` if it has the classic design.

The first run creates a file with the private keys of the published site: `.live.vars` for `live`, and `.exploration1.vars` for `exploration1`. Git ignores these files. Keep a copy in a safe place: without it, the next publication makes new keys, which signs everyone out and ends all notifications. An IsThereAnyDeal key and a Steam Web API key can be entered there, and are used after the next publication.

On Cloudflare's free plan, one hourly run is kept to 50 watched folders and 30 notifications. The rest follow in the next runs. The limits are at the top of `src/worker/alerts.ts`.

The published sites are test versions for now: they are marked "Test", show no advertisement spaces and ask search engines to stay away. `PUBLISH_AS_TEST` in `src/client/site.ts` turns this off. The same file holds the address for problem reports, and the contact and country shown on the privacy page. Both addresses are empty during the test phase, which hides their links. A public site needs a contact. The copy on a computer keeps the advertisement spaces.

Before opening the site to the public or showing advertisements, check the terms of the [Steam Web API](https://steamcommunity.com/dev/apiterms), Steam and IsThereAnyDeal, and add contact details to the privacy page.
