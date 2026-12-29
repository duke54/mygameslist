import type { Period, Reply } from "../../shared/types";
import { ON_WISHLIST, type Filters } from "./games";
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

/** Puts the filters in use into words, in the order of the filter panel. */
export function describe(f: Filters, period: Period, { money, tagNames, groups, friends }: Pick<Library, "money" | "tagNames" | "groups" | "friends">): Criterion[] {
  const list: (Criterion | false)[] = [
    f.text.trim() !== "" && { key: "text", text: `Name has "${f.text.trim()}"`, off: { text: "" } },
    f.maxPrice !== null && { key: "maxPrice", text: `${money(f.maxPrice * 100)} or less`, off: { maxPrice: null } },
    f.minDiscount !== null && { key: "minDiscount", text: `${f.minDiscount}% off or more`, off: { minDiscount: null } },
    f.onSale && { key: "onSale", text: "On sale", off: { onSale: false } },
    f.atLow && { key: "atLow", text: `Lowest price ${PERIOD_WORDS[period]}`, off: { atLow: false } },
    f.minReviews !== null && { key: "minReviews", text: `${f.minReviews}% positive or more`, off: { minReviews: null } },
    f.status !== "all" && { key: "status", text: f.status === "released" ? "Released" : "Not released yet", off: { status: "all" } },
    f.tag !== null && { key: "tag", text: tagNames[f.tag] ?? "Unknown Steam tag", off: { tag: null } },
    f.label !== null && { key: "label", text: `Tagged "${f.label}"`, off: { label: null } },
    f.folder !== null && { key: "folder", text: folderText(f.folder, groups), off: { folder: null } },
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
  if (folder === ON_WISHLIST) return "Not in a group";
  const group = groups.find((g) => g.id === folder);
  return group ? `In "${group.name}"` : "In a deleted group";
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
