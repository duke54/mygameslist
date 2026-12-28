# My Games List

A website that sorts a Steam wishlist into groups, shows what each group costs, and opens every game on Steam ready to buy.

## What it does

- Signs in through Steam and loads the public wishlist with prices, discounts, reviews and tags.
- Sorts by discount, price, Steam rank, review score, release date, sale end, and lowest price since a chosen date.
- Filters by name, price, discount, review score, Steam tag, custom tag and release status.
- Splits the list into sections, such as price ranges or Steam tags. Any section can be saved as a group.
- Gives each group a purchase page with a total price, store links, Steam app links and an optional shared link.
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

Without a key, price history starts on the day a game is first loaded. To import older prices, register an app with [IsThereAnyDeal](https://docs.isthereanydeal.com/), then put its API key in `.dev.vars` as `ITAD_API_KEY` and restart.

## Change the look

| To change | Edit |
| --- | --- |
| Colours, fonts, corners | `src/client/theme.css` |
| Advertisement spaces: sizes, or turning them off | `src/client/ads.ts` |

## Project layout

| Folder | Contents |
| --- | --- |
| `src/client` | The pages, built with React and Tailwind CSS |
| `src/worker` | The server, a Cloudflare Worker: sign-in, Steam data, groups, price history |
| `src/shared` | Types and limits used by both |
| `migrations` | Database structure (Cloudflare D1) |
| `test` | Tests, run with `npm test` |

## Publish it

A free Cloudflare account is enough to start.

1. `npx cf auth login`
2. `npx cf d1 create`, then copy the new ID into `DATABASE_ID` in `cloudflare.config.ts`.
3. Set two secrets with `npx cf workers secrets update <NAME> --worker mygameslist`: `SESSION_SECRET` (a long random value) and `ITAD_API_KEY` (a key, or `off`).
4. `npm run deploy`

Before opening the site to the public or showing advertisements, check the terms of the [Steam Web API](https://steamcommunity.com/dev/apiterms), Steam and IsThereAnyDeal, and add contact details to the privacy page.
