import { describe, expect, it } from "vitest";
import { gameOf, parseRich, textOf, type Element, type Node } from "../../src/client/lib/richText";

const parse = (source: string) => parseRich(source, 620);
const find = (nodes: Node[], tag: string): Element[] => nodes.flatMap((n) => (typeof n === "string" ? [] : [...(n.tag === tag ? [n] : []), ...find(n.children, tag)]));
const text = (nodes: Node[]) => nodes.map(textOf).join("");

describe("text with Steam's formatting", () => {
  it("builds a tree from marks and keeps other words in brackets", () => {
    expect(parse("[b]Bold[/b] and [i]more[/i] [missed]")).toEqual([{ tag: "b", children: ["Bold"] }, " and ", { tag: "i", children: ["more"] }, " [missed]"]);
  });

  it("ends a list item where the next begins, also in a list within a list", () => {
    const [list] = find(parse("[list]\n[*]One\n[*]Two[list][*]A[*]B[/list]\n[*]Three[/list] after"), "ul");
    expect(list!.children.map((c) => (typeof c === "string" ? c : c.tag))).toEqual(["li", "li", "li"]);
    expect(find([list!.children[1]!], "li")).toHaveLength(3);
    expect(text(parse("[list][*]One[/list] after"))).toBe("One after");
  });

  it("reads news written in HTML", () => {
    const nodes = parse("<ul><li>Fixed a &lt;bug&gt;</li></ul><br>I <3 this <script>x</script>");
    expect(find(nodes, "li").map(textOf)).toEqual(["Fixed a <bug>"]);
    expect(text(nodes)).toContain("I <3 this");
  });

  it("follows only links to web pages", () => {
    const link = (source: string) => find(parse(source), "link")[0]?.url;
    expect(link("[url=https://a.test/x]A[/url]")).toBe("https://a.test/x");
    expect(link('[url="https://a.test"]A[/url]')).toBe("https://a.test/");
    expect(link("[url]https://b.test[/url]")).toBe("https://b.test/");
    expect(link("[url=https://steamcommunity.com/linkfilter/?u=https%3A%2F%2Fc.test%2F]C[/url]")).toBe("https://c.test/");
    expect(link("<a href='https://d.test'>D</a>")).toBe("https://d.test/");
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "nothing"]) expect(link(`[url=${bad}]Click[/url]`), bad).toBeUndefined();
    expect(text(parse("[url=javascript:alert(1)]Click[/url]"))).toBe("Click");
  });

  it("loads pictures and films only from Steam", () => {
    const img = (source: string) => find(parse(source), "img")[0]?.url;
    expect(img('[img src="{STEAM_CLAN_IMAGE}/1/a.png"][/img]')).toBe("https://clan.fastly.steamstatic.com/images/1/a.png");
    expect(img("[img]{STEAM_APP_IMAGE}/extras/a.png[/img]")).toBe("https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/620/extras/a.png");
    expect(img('[img src="https://tracker.test/a.png"][/img]')).toBeUndefined();
    expect(img('[img src="https://steamstatic.com.evil.test/a.png"][/img]')).toBeUndefined();
    const [film] = find(parse('[img src="x" poster="{STEAM_APP_IMAGE}/p.avif" mp4="{STEAM_APP_IMAGE}/v.mp4"][/img]'), "video");
    expect(film).toMatchObject({ url: expect.stringMatching(/620\/v\.mp4$/), poster: expect.stringMatching(/620\/p\.avif$/) });
    expect(find(parse("[previewyoutube=epJjlDJbKYs;full][/previewyoutube]"), "youtube")[0]?.url).toBe("https://www.youtube.com/watch?v=epJjlDJbKYs");
  });

  it("copes with marks that are never closed or never opened", () => {
    expect(text(parse("[/b]a[b]b[i]c[/b]d[/i]"))).toBe("abcd");
    expect(parse("")).toEqual([]);
  });

  it("recognises links to games", () => {
    expect(gameOf("https://store.steampowered.com/app/1245620/ELDEN_RING/")).toBe(1245620);
    expect(gameOf("https://store.steampowered.com/news/")).toBeNull();
  });
});
