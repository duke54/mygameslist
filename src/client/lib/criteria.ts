import type { Period, Reply } from "../../shared/types";
import { LANGUAGE_NAMES } from "../../shared/languages";
import { pathTo } from "../../shared/tree";
import { DECK_NAMES, KIND_NAMES, SYSTEM_NAMES, TRAIT_NAMES } from "./facets";
import { ALL_AREAS, NO_AREA, ON_WISHLIST, type Filters } from "./games";
import type { Library } from "./useLibrary";

export const PERIOD_NAMES: Record<Period, string> = { sale: "Since last sale", year: "In the last year", ever: "Ever" };

/** The same, for use inside a sentence. */
export const PERIOD_WORDS: Record<Period, string> = { sale: "since the last sale", year: "in the last year", ever: "ever recorded" };

export const REPLY_TEXT: Record<Reply, string> = { interested: "Interested", owned: "Owned", declined: "Not for me" };

export interface Criterion {
  key: string;
  text: string;
  /** Changes the filters so that the criterion is no longer in use. */
  off: Partial<Filters>;
}

const except = <T>(list: readonly T[], value: T) => list.filter((x) => x !== value);

/** Puts the filters in use into words, in the order of the filter column. */
export function describe(f: Filters, period: Period, { money, tagNames, groups, friends, areas }: Pick<Library, "money" | "tagNames" | "groups" | "friends" | "areas">): Criterion[] {
  /** One match is enough, so the choices share a criterion. */
  const either = (names: string[]) => names.join(" or ");
  const tagName = (id: number) => tagNames[id] ?? "Unknown Steam tag";
  const list: (Criterion | false)[] = [
    f.text.trim() !== "" && { key: "text", text: `Name has "${f.text.trim()}"`, off: { text: "" } },
    f.maxPrice !== null && { key: "maxPrice", text: `${money(f.maxPrice * 100)} or less`, off: { maxPrice: null } },
    f.minDiscount !== null && { key: "minDiscount", text: `${f.minDiscount}% off or more`, off: { minDiscount: null } },
    f.onSale && { key: "onSale", text: "On sale", off: { onSale: false } },
    f.hideFree && { key: "hideFree", text: "Not free to play", off: { hideFree: false } },
    f.atLow && { key: "atLow", text: `Lowest price ${PERIOD_WORDS[period]}`, off: { atLow: false } },
    f.minReviews !== null && { key: "minReviews", text: `${f.minReviews}% positive or more`, off: { minReviews: null } },
    f.status !== "all" && { key: "status", text: f.status === "released" ? "Released" : "Not released yet", off: { status: "all" } },
    ...f.tags.map((id) => ({ key: `tag ${id}`, text: tagName(id), off: { tags: except(f.tags, id) } })),
    ...f.notTags.map((id) => ({ key: `not ${id}`, text: `Not ${tagName(id)}`, off: { notTags: except(f.notTags, id) } })),
    ...f.labels.map((l) => ({ key: `label ${l}`, text: `My tag "${l}"`, off: { labels: except(f.labels, l) } })),
    ...f.notLabels.map((l) => ({ key: `no label ${l}`, text: `Not my tag "${l}"`, off: { notLabels: except(f.notLabels, l) } })),
    f.kinds.length > 0 && { key: "kinds", text: either(f.kinds.map((k) => KIND_NAMES[k])), off: { kinds: [] } },
    ...f.traits.map((id) => ({ key: `trait ${id}`, text: TRAIT_NAMES[id] ?? "Unknown feature", off: { traits: except(f.traits, id) } })),
    ...f.notTraits.map((id) => ({ key: `no trait ${id}`, text: `Not ${TRAIT_NAMES[id] ?? "an unknown feature"}`, off: { notTraits: except(f.notTraits, id) } })),
    f.deck.length > 0 && { key: "deck", text: `Steam Deck: ${either(f.deck.map((d) => DECK_NAMES[d]))}`, off: { deck: [] } },
    f.systems.length > 0 && { key: "systems", text: either(f.systems.map((s) => SYSTEM_NAMES[s])), off: { systems: [] } },
    f.languages.length > 0 && { key: "languages", text: f.languages.length > 3 ? `${f.languages.length} languages` : `In ${either(f.languages.map((id) => LANGUAGE_NAMES[id] ?? "an unknown language"))}`, off: { languages: [] } },
    f.folder !== null && { key: "folder", text: folderText(f.folder, groups), off: { folder: null } },
    f.area !== null && { key: "area", text: f.area === ALL_AREAS ? "Placed games too" : f.area === NO_AREA ? "No intention yet" : `Intention "${areas.find((a) => a.id === f.area)?.title ?? "a removed one"}"`, off: { area: null } },
    f.recommended && { key: "recommended", text: "Recommended by friends", off: { recommended: false } },
    f.from.length > 0 && {
      key: "from",
      text: `Recommended by ${f.from.map((id) => friends.find((x) => x.id === id)?.name ?? "a former friend").join(f.fromAll ? " and " : " or ")}`,
      off: { from: [], fromAll: false },
    },
    f.reply !== "open" && { key: "reply", text: f.reply === "all" ? "All answers" : `Answer: ${REPLY_TEXT[f.reply]}`, off: { reply: "open" } },
  ];
  return list.filter((c) => c !== false);
}

function folderText(folder: string, groups: Library["groups"]): string {
  if (folder === ON_WISHLIST) return "Not in a folder";
  const path = pathTo(groups, folder);
  return path.length ? `In "${path.map((g) => g.name).join(" / ")}"` : "In a deleted folder";
}

/** A name made from the criteria, cut at a whole criterion where possible. */
export function suggestName(criteria: Criterion[], max: number): string {
  let name = "";
  for (const { text } of criteria) {
    const longer = name ? `${name}, ${text}` : text;
    if (longer.length > max) break;
    name = longer;
  }
  return name || (criteria[0]?.text.slice(0, max) ?? "");
}
