import { describe, expect, it } from "vitest";
import { languageChoice, languageText, NO_FILTER, placeOf, playTime, playTimeText, readKept, STOPS, usedFilters, writeKept } from "../../src/client/lib/reviewChoices";

describe("review filters", () => {
  it("turns slider places into hours and back", () => {
    expect(playTime(0, STOPS.length - 1)).toEqual({ minHours: null, maxHours: null });
    expect(playTime(1, 4)).toEqual({ minHours: 1, maxHours: 10 });
    for (let min = 0; min < STOPS.length - 1; min++) {
      for (let max = min + 1; max < STOPS.length; max++) {
        const { minHours, maxHours } = playTime(min, max);
        expect([placeOf(minHours, "min"), placeOf(maxHours, "max")]).toEqual([min, max]);
      }
    }
  });

  it("keeps the slider's ends apart, so that the longest time is never 0", () => {
    expect(playTime(0, 0)).toEqual({ minHours: null, maxHours: 1 });
    expect(playTime(5, 2)).toEqual({ minHours: 20, maxHours: 50 });
    expect(playTime(99, 99)).toEqual({ minHours: 100, maxHours: null });
  });

  it("puts play time and languages into words", () => {
    expect(playTimeText({ minHours: 1, maxHours: null })).toBe("Played over 1 hour");
    expect(playTimeText({ minHours: null, maxHours: 5 })).toBe("Played up to 5 hours");
    expect(playTimeText({ minHours: 1, maxHours: 5 })).toBe("Played 1 to 5 hours");
    expect(languageText([])).toBe("All languages");
    expect(languageText(["english", "koreana"])).toBe("English, Korean");
    expect(languageText(["english", "french", "german", "thai"])).toBe("4 languages");
    expect([languageChoice([]), languageChoice(["english"]), languageChoice(["german"])]).toEqual(["all", "english", "custom"]);
  });

  it("names the filters in use, and each can be taken back", () => {
    let filter = { ...NO_FILTER, kind: "negative", source: "other", languages: ["german"], period: "year", minHours: 10, deck: true } as typeof NO_FILTER;
    expect(usedFilters(filter).map((f) => f.key)).toEqual(["kind", "source", "languages", "period", "hours", "deck"]);
    for (const { off } of usedFilters(filter)) filter = { ...filter, ...off };
    expect(filter).toEqual(NO_FILTER);
    expect(usedFilters(NO_FILTER)).toEqual([]);
    expect(usedFilters({ ...NO_FILTER, languages: [] }).map((f) => f.text)).toEqual(["All languages"]);
  });

  it("remembers languages, display and helpfulness, and nothing that is damaged", () => {
    const kept = { display: "funny", filter: { ...NO_FILTER, languages: ["french", "thai"], quality: false } } as const;
    expect(readKept(writeKept({ ...kept, filter: { ...kept.filter, languages: [...kept.filter.languages], kind: "negative" } }))).toEqual(kept);
    expect(readKept(writeKept({ display: "summary", filter: { ...NO_FILTER, languages: [] } })).filter.languages).toEqual([]);
    for (const bad of [null, "", "toString 1 klingon", "x"]) expect(readKept(bad)).toEqual({ display: "summary", filter: NO_FILTER });
  });
});
