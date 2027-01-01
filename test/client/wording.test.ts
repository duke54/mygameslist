import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Nothing is sold on this site. Games are acquired on Steam, so no text of the site speaks of buying,
 * and no picture shows a cart. Names inside the code are free.
 */
const WORDS = /\b(buy|buys|buying|buyers?|bought|purchas\w*|carts?|checkout|shopping|pay|pays|paid|paying|payments?)\b/i;
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : join(dir, f.name)));
const code = ["src/client", "src/worker", "src/extension", "src/shared"].flatMap(files).map((f) => f.replaceAll("\\", "/")).filter((f) => /\.(tsx?|html|json)$/.test(f));

/** The pieces of a file that could be seen: text between tags, and strings that look like words and not like code. */
function visible(source: string): string[] {
  const plain = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\s\/\/ .*$/gm, "");
  const between = [...plain.matchAll(/[>}]([^<>{}=;]*)[<{]/g)].map((m) => m[1]!).filter((s) => !/&&|\w\(|\("|\w: \w+\[|\b(function|export|async)\b|\w_\w/.test(s));
  const strings = [...plain.matchAll(/"([^"\n]*)"|`([^`]*)`/g)].map((m) => (m[1] ?? m[2])!.replace(/\$\{[^}]*\}/g, "…"));
  return [...between, ...strings.filter((s) => (/^[A-Z…]/.test(s) || /[a-z] [a-z]/.test(s)) && !/^(\/|INSERT|SELECT|DELETE|UPDATE)|[.-]\/|SELECT |FROM /.test(s))].map((s) => s.replace(/\s+/g, " ").trim());
}

describe("wording", () => {
  it("does not speak of buying", () => {
    const found = [...code.filter((f) => !f.endsWith("IconSet.tsx")), "index.html"].flatMap((file) => visible(readFileSync(file, "utf8")).filter((text) => WORDS.test(text)).map((text) => `${file}: ${text.slice(0, 120)}`));
    expect(found).toEqual([]);
  });
  it("calls the places of games folders, not groups", () => {
    const found = [...code.filter((f) => !f.endsWith("IconSet.tsx")), "index.html"].flatMap((file) => visible(readFileSync(file, "utf8")).filter((text) => /\bgroups?\b/i.test(text) && !/^group [a-z]|group[-/_]|, groups:|: Group\)/.test(text)).map((text) => `${file}: ${text.slice(0, 120)}`));
    expect(found).toEqual([]);
  });
  it("finds such words where they stand", () => {
    expect(visible('<p>\n  Start buying {n}\n</p>').some((t) => WORDS.test(t))).toBe(true);
    expect(visible('const a = "Open the cart";').some((t) => WORDS.test(t))).toBe(true);
    expect(visible('import { buy } from "./buying"; // buy now').some((t) => WORDS.test(t))).toBe(false);
  });
  it("shows a cart only among the icons for folders", () => {
    const icons = code.filter((file) => /Shopping(Cart|Bag|Basket)|store-cart/.test(readFileSync(file, "utf8")));
    expect(icons).toEqual(["src/client/components/IconSet.tsx"]);
  });
});
