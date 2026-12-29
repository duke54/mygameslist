/** A stretch of review text. Spoilers stay hidden until the reader asks for them. */
export interface ReviewPart {
  text: string;
  spoiler: boolean;
}

const TAGS = "h[1-6]|b|i|u|strike|list|olist|\\*|url|quote|code|noparse|table|tr|th|td|hr|p|img|previewyoutube";
const MARK = new RegExp(`\\[/?(?:${TAGS})(?:[= ][^\\]\\n]*)?\\]`, "gi");

/** Turns Steam's formatting marks into plain text. Other square brackets are kept as written. */
export function reviewParts(source: string): ReviewPart[] {
  return source
    .replace(/\r\n?/g, "\n")
    .split(/(\[spoiler\][\s\S]*?\[\/spoiler\])/i)
    .map((part) => {
      const spoiler = /^\[spoiler\]/i.test(part);
      const inner = spoiler ? part.slice("[spoiler]".length, -"[/spoiler]".length) : part;
      return { text: plain(inner), spoiler };
    })
    .filter((part) => part.text !== "");
}

function plain(text: string): string {
  return text
    .replace(/\[\*\]\s*/g, "\n\u2022 ")
    .replace(MARK, "")
    .replace(/\n[ \t]*(\n[ \t]*)+/g, "\n\n");
}

/** Play time as Steam words it, such as "12.5 hours". */
export function hours(minutes: number): string {
  const value = Math.round(minutes / 6) / 10;
  return `${value.toLocaleString("en")} ${value === 1 ? "hour" : "hours"}`;
}
