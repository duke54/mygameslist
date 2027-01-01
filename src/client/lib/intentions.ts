import { Clock, CircleHelp, TrendingDown, Users, type LucideIcon } from "lucide-react";
import { isLowEnough } from "../../shared/intentions";
import type { Area, AreaGame, AreaKind, Ask, AskAnswer, Friend } from "../../shared/types";
import { isAvailable, total, type Entry } from "./games";

/** What each way to carry out an intention is called, and what the site does for it. */
export const AREA_KIND_TEXT: Record<AreaKind, { name: string; about: string; Icon: LucideIcon }> = {
  now: { name: "Get now", about: "The guide opens each game on Steam, one after the other.", Icon: Clock },
  friends: { name: "Get with friends", about: "Friends are asked, and a game is ready once one of them has confirmed.", Icon: Users },
  price: { name: "Wait for a lower price", about: "Prices are checked every hour. A message follows as soon as one is low enough.", Icon: TrendingDown },
  open: { name: "Decide later", about: "The games only stay together. Nothing is sent and nothing is watched.", Icon: CircleHelp },
};

export const ANSWER_TEXT: Record<AskAnswer, string> = { yes: "Confirmed", later: "Later", no: "Declined", owned: "Has it already" };

/** Begins the names of drop places that give games an intention. */
export const DROP_AREA = "area:";
/** The Collection, where games lie that belong together without an intention. It stands among the areas. */
export const COLLECTION_ID = "collection";
/** The drop place that makes a new area. */
export const DROP_NEW_AREA = "new-area";

/** The area of each game that is in one. */
export const areaOfGames = (areas: Area[]): Map<number, Area> => new Map(areas.flatMap((area) => area.games.map((g) => [g.appid, area] as const)));

/** Puts games into an area, or into none. */
export function placeInArea(areas: Area[], appids: number[], to: string | null, now: number, priceOf: (appid: number) => number | null): Area[] {
  const moving = new Set(appids);
  const before = new Map(areas.flatMap((a) => a.games.map((g) => [g.appid, { ...g, area: a.id }] as const)));
  return areas.map((area) => {
    const rest = area.games.filter((g) => !moving.has(g.appid) || area.id === to);
    if (area.id !== to) return rest.length === area.games.length ? area : { ...area, games: rest };
    const here = new Set(rest.map((g) => g.appid));
    const added = [...moving].filter((id) => !here.has(id)).map((appid): AreaGame => ({ appid, at: now, price: priceOf(appid), target: before.get(appid)?.target ?? null }));
    return { ...area, games: [...rest, ...added] };
  });
}

export interface Placed {
  game: AreaGame;
  entry: Entry;
  /** True when the intention can be carried out now. */
  ready: boolean;
  /** What the game waits for, or why it is ready. */
  text: string;
  /** The friends who were asked about it. */
  asked: { friend: Friend; answer: AskAnswer | null }[];
}

interface Known {
  entries: ReadonlyMap<number, Entry>;
  sent: Ask[];
  friends: Friend[];
  money: (amount: number) => string;
}

/** The games of an area with what each one waits for. Games that are not loaded yet are left out. */
export function placedGames(area: Area, { entries, sent, friends, money }: Known): Placed[] {
  return area.games.flatMap((game) => {
    const entry = entries.get(game.appid);
    if (!entry) return [];
    const asked = friends.flatMap((friend) => {
      const ask = sent.find((s) => s.appid === game.appid && s.friend === friend.id);
      return ask ? [{ friend, answer: ask.answer }] : [];
    });
    return [{ game, entry, asked, ...state(area, game, entry, asked, money) }];
  });
}

const confirms = (answer: AskAnswer | null) => answer === "yes" || answer === "owned";

function state(area: Area, game: AreaGame, entry: Entry, asked: Placed["asked"], money: Known["money"]): { ready: boolean; text: string } {
  if (!isAvailable(entry)) return { ready: false, text: entry.comingSoon ? "Not released yet" : "Not on sale on Steam" };
  if (area.kind === "now") return { ready: true, text: "" };
  if (area.kind === "open") return { ready: false, text: "" };
  if (area.kind === "friends") {
    const yes = asked.filter((a) => confirms(a.answer));
    if (yes.length) return { ready: true, text: `${yes.map((a) => a.friend.name).join(", ")} ${yes.length === 1 && yes[0]!.answer === "owned" ? "has it already" : "confirmed"}` };
    if (asked.length === 0) return { ready: false, text: "No friend asked yet" };
    const waiting = asked.filter((a) => a.answer === null);
    return { ready: false, text: waiting.length ? `Waiting for ${waiting.map((a) => a.friend.name).join(", ")}` : asked.map((a) => `${a.friend.name}: ${ANSWER_TEXT[a.answer!].toLowerCase()}`).join(", ") };
  }
  const { price } = entry;
  if (!price) return { ready: true, text: "Free" };
  const goal = game.target !== null ? `${money(game.target)} or less` : area.percent !== null ? `${area.percent}% off or more` : game.price !== null ? `less than ${money(game.price)}` : "a lower price";
  return isLowEnough(price, game, area.percent) ? { ready: true, text: `Reached: ${goal}` } : { ready: false, text: `Waits for ${goal}` };
}

/** The figures of an area for its title. */
export function areaSum(placed: Placed[]) {
  return { ...total(placed.map((p) => p.entry)), ready: placed.filter((p) => p.ready).length };
}
