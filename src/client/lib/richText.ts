/**
 * Steam writes descriptions and news with marks in square brackets, and some news in HTML. This turns both into a
 * small tree, which RichText.tsx draws. Nothing is ever put into the page as HTML, and unknown marks are dropped.
 */

export type Node = string | Element;
export interface Element {
  tag: Tag;
  children: Node[];
  /** Address of a link, picture or film. */
  url?: string;
  /** For a film: the picture shown before it plays. */
  poster?: string;
}
export type Tag = "p" | "h" | "b" | "i" | "u" | "s" | "ul" | "ol" | "li" | "quote" | "code" | "spoiler" | "link" | "img" | "video" | "youtube" | "hr" | "table" | "tr" | "td" | "th";

const TAGS: Record<string, Tag> = {
  p: "p", h1: "h", h2: "h", h3: "h", h4: "h", h5: "h", h6: "h", b: "b", strong: "b", i: "i", em: "i", u: "u", strike: "s", s: "s",
  list: "ul", ul: "ul", olist: "ol", ol: "ol", "*": "li", li: "li", quote: "quote", blockquote: "quote", code: "code", spoiler: "spoiler",
  url: "link", a: "link", dynamiclink: "link", img: "img", video: "video", previewyoutube: "youtube", hr: "hr", table: "table", tr: "tr", td: "td", th: "th",
};
/** Marks that only arrange what is inside them. */
const IGNORED = new Set(["carousel", "expand", "center", "noparse", "tbody", "thead", "div", "span", "font", "sub", "sup", "small", "color", "size"]);
const EMPTY = new Set<Tag>(["hr"]);

const PLACES: Record<string, string> = {
  "{STEAM_CLAN_IMAGE}": "https://clan.fastly.steamstatic.com/images",
  "{STEAM_CLAN_LOC_IMAGE}": "https://clan.fastly.steamstatic.com/images",
};
/** Pictures and films load only from Steam's own servers, so that no other site learns about the visitor. */
const STEAM_FILES = /^https:\/\/([\w-]+\.)+steamstatic\.com\//;

const MARK = /\[(\/)?([a-z][a-z0-9]*|\*)((?:=|\s)(?:"[^"]*"|[^\]"])*)?\]/gi;
const MARKUP = /<(\/)?([a-z][a-z0-9]*)((?:\s(?:"[^"]*"|'[^']*'|[^>"'])*)?)\/?>/gi;

export function parseRich(source: string, appid: number): Node[] {
  const root: Element = { tag: "p", children: [] };
  const open: { el: Element; name: string }[] = [{ el: root, name: "" }];
  const here = () => open.at(-1)!.el;
  const close = (name: string) => {
    const at = open.findLastIndex((o) => o.name === name);
    if (at > 0) open.length = at;
  };
  const write = (text: string) => {
    if (text) here().children.push(text);
  };

  const text = asMarks(source);
  let from = 0;
  for (const mark of text.matchAll(MARK)) {
    const [all, closing, rawName, rest = ""] = mark;
    const name = rawName!.toLowerCase();
    const tag = Object.hasOwn(TAGS, name) ? TAGS[name] : undefined;
    // Other words in brackets, such as [missed], are part of the text.
    if (!tag && !IGNORED.has(name)) continue;
    write(text.slice(from, mark.index));
    from = mark.index + all.length;
    if (!tag) continue;
    if (closing) {
      close(name);
      continue;
    }
    // A list item ends where the next one begins.
    if (tag === "li") {
      const item = open.findLastIndex((o) => o.el.tag === "li");
      const list = open.findLastIndex((o) => o.el.tag === "ul" || o.el.tag === "ol");
      if (item > list) open.length = item;
    }
    const el: Element = { tag, children: [] };
    if (tag === "link") el.url = webLink(attribute(rest, "href") ?? plainValue(rest));
    if (tag === "img") el.url = file(attribute(rest, "src") ?? plainValue(rest), appid);
    if (tag === "video") {
      el.url = file(attribute(rest, "mp4") ?? attribute(rest, "webm"), appid);
      el.poster = file(attribute(rest, "poster"), appid);
    }
    if (tag === "img" && attribute(rest, "mp4")) {
      el.tag = "video";
      el.poster = file(attribute(rest, "poster"), appid);
      el.url = file(attribute(rest, "mp4"), appid);
    }
    if (tag === "youtube") {
      const id = /^=?"?([\w-]{6,20})/.exec(rest)?.[1];
      el.url = id && `https://www.youtube.com/watch?v=${id}`;
    }
    here().children.push(el);
    if (!EMPTY.has(tag)) open.push({ el, name });
  }
  write(text.slice(from));
  return clean(root.children, appid);
}

/** Gives HTML the same shape as Steam's marks. Loose signs, such as "<3", stay as they are. */
function asMarks(source: string): string {
  return source
    .replace(/\r\n?/g, "\n")
    .replace(MARKUP, (all, closing: string | undefined, name: string, rest: string) => {
      const tag = name.toLowerCase();
      if (tag === "br") return "\n";
      if (tag === "script" || tag === "style") return "";
      return Object.hasOwn(TAGS, tag) || IGNORED.has(tag) ? `[${closing ?? ""}${tag}${rest.replace(/'/g, '"')}]` : all;
    })
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name: string) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " })[name]!);
}

/** Fills in what stands between the marks, and leaves out what would show nothing. */
function clean(nodes: Node[], appid: number): Node[] {
  return nodes.flatMap((node): Node | Node[] => {
    if (typeof node === "string") {
      const text = node.replace(/\n{3,}/g, "\n\n");
      return text || [];
    }
    if (node.tag === "img" || node.tag === "video") {
      // Older posts put the address between the marks.
      const url = node.url ?? (node.tag === "img" ? file(textOf(node), appid) : undefined);
      return url ? { ...node, url, children: [] } : [];
    }
    if (node.tag === "hr") return node;
    if (node.tag === "youtube") return node.url ? { ...node, children: [] } : [];
    const children = clean(node.children, appid);
    if (node.tag === "link") {
      const url = node.url ?? webLink(textOf(node).trim());
      if (!url) return children;
      return { ...node, url, children: children.length ? children : [url] };
    }
    if (["ul", "ol", "table", "tr"].includes(node.tag)) {
      // Line breaks between the parts are only layout in the source.
      const parts = children.filter((c) => typeof c !== "string" || c.trim() !== "");
      return parts.length ? { ...node, children: parts } : [];
    }
    return children.length || node.tag === "td" || node.tag === "th" ? { ...node, children } : [];
  });
}

export function textOf(node: Node): string {
  return typeof node === "string" ? node : node.children.map(textOf).join("");
}

const attribute = (rest: string, name: string) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`, "i").exec(rest)?.[1];
/** The value in [url=address]. */
const plainValue = (rest: string) => /^="?([^"\s]+)/.exec(rest)?.[1];

function webLink(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
    // Steam's page that warns about leaving Steam only stands in the way here.
    const target = /^(www\.)?steamcommunity\.com$/.test(url.hostname) && url.pathname.startsWith("/linkfilter") ? (url.searchParams.get("url") ?? url.searchParams.get("u")) : null;
    return target ? webLink(target) : url.href;
  } catch {
    return undefined;
  }
}

function file(value: string | undefined, appid: number): string | undefined {
  if (!value) return undefined;
  const url = value
    .trim()
    .replace("{STEAM_APP_IMAGE}", `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appid}`)
    .replace(/\{STEAM_CLAN(_LOC)?_IMAGE\}/, (place) => PLACES[place]!)
    .replace(/^http:/, "https:");
  return STEAM_FILES.test(url) ? url : undefined;
}

/** The game that a link to Steam's store or community leads to. */
export function gameOf(url: string): number | null {
  const id = /^https?:\/\/store\.steampowered\.com\/app\/(\d+)/.exec(url)?.[1];
  return id ? Number(id) : null;
}
