/** Steam sends numbers only. Checked against the names in its store on 29 December 2026. */
const NAMES = [
  "English", "German", "French", "Italian", "Korean", "Spanish (Spain)", "Simplified Chinese", "Traditional Chinese", "Russian", "Thai", "Japanese",
  "Portuguese (Portugal)", "Polish", "Danish", "Dutch", "Finnish", "Norwegian", "Swedish", "Hungarian", "Czech", "Romanian", "Turkish",
  "Portuguese (Brazil)", "Bulgarian", "Greek", "Arabic", "Ukrainian", "Spanish (Latin America)", "Vietnamese", undefined, "Indonesian",
];
/** Steam's second list of languages starts again at 0, so here its numbers begin at 100. */
const MORE: Record<number, string> = { 8: "Belarusian", 10: "Catalan", 17: "Georgian", 28: "Kazakh" };
const SECOND = 100;

/** The name of each language number of this site. */
export const LANGUAGE_NAMES: Readonly<Record<number, string>> = Object.fromEntries([
  ...NAMES.flatMap((name, i) => (name ? [[i, name]] : [])),
  ...Object.entries(MORE).map(([i, name]) => [SECOND + Number(i), name]),
]);

/** Null for a language whose name is not known. */
export function languageOf({ elanguage = -1, eadditionallanguage = -1 }: { elanguage?: number; eadditionallanguage?: number }): number | null {
  const id = elanguage >= 0 ? elanguage : eadditionallanguage >= 0 ? SECOND + eadditionallanguage : -1;
  return LANGUAGE_NAMES[id] ? id : null;
}
