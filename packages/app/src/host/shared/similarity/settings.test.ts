import { describe, expect, it } from "vitest";

import { A, B, REPORT } from "./fixture";
import { excludedNow, numbered } from "./model";
import { calculator, DEFAULT, PRESETS, sameSettings, sourceKind, type Settings } from "./settings";

const SHARE = { percent: REPORT.percent, matchedWords: REPORT.matchedWords };
const of = (report = REPORT, share = SHARE, excluded?: ReadonlySet<string>) => {
  const { sources, places } = numbered(report);
  return calculator(report, sources, places, share, excluded);
};
const set = (part: Partial<Settings>): Settings => ({ ...DEFAULT, ...part });
const CITED = set({ categories: PRESETS.citations.categories });

describe("calculator", () => {
  it("gives the server's number by default, and computes the same from the fixture", () => {
    const odd = { percent: 11.1, matchedWords: 99 };
    expect(of(REPORT, odd)(DEFAULT)).toMatchObject(odd);
    // A choice that changes the settings and not the words keeps the server's number too.
    expect(of(REPORT, odd)(set({ categories: ["uncited"] }))).toMatchObject(odd);
    // With every counted kind off and on again the own count is the server's.
    const ask = of();
    expect(ask(set({ categories: [] })).matchedWords).toBe(0);
    expect(ask(CITED).matchedWords).toBe(REPORT.matchedWords + 4);
    expect(ask(CITED).percent).toBe(62.5);
  });
  it("counts a word once however many sources have it", () => {
    const [, uncited] = REPORT.matches;
    const twice = of({ ...REPORT, matches: [...REPORT.matches, { ...uncited!, sourceId: B }] })(CITED);
    expect(twice.matchedWords).toBe(10);
    expect(twice.sources.map(({ id, words }) => [id, words])).toEqual([[A, 6], [B, 4]]);
  });
  it("leaves out short matches and small sources, not what the server already limited", () => {
    const ask = of();
    expect(ask(set({ minWords: 10 }))).toMatchObject({ percent: 0, matchedWords: 0, places: [], sources: [] });
    expect(ask({ ...CITED, minSource: 5 }).places).toHaveLength(2);
    const small = of({ ...REPORT, countedWords: 600 }, SHARE)({ ...CITED, minSource: 1 });
    expect(small.places.map(({ sourceId }) => sourceId)).toEqual([A]);
  });
  it("leaves out a kind of source by its host; a source without a web address is neither", () => {
    expect(of()(set({ without: ["web"] })).places.map(({ sourceId }) => sourceId)).toEqual([B]);
    expect(of()(set({ without: ["paper"] })).places).toHaveLength(2);
    expect([sourceKind("https://hrcak.srce.hr/1"), sourceKind("https://vijesti.example.invalid/a"), sourceKind(null), sourceKind("ftp://doi.org/x")])
      .toEqual(["paper", "web", null, null]);
  });
  it("keeps an excluded source out under every setting", () => {
    const excluded = excludedNow([{ exclusionId: "x", source: { id: A, title: "", url: null }, reason: "other", text: "", excludedBy: { name: null, role: "teacher" }, excludedAt: REPORT.checkedAt, restoration: null }]);
    const ask = of(REPORT, { percent: 0, matchedWords: 0 }, excluded);
    expect(ask(CITED).matchedWords).toBe(4);
    for (const settings of Object.values(PRESETS)) expect(ask(settings).matchedWords).toBeLessThanOrEqual(4);
  });
  it("compares settings as sets", () => {
    expect(sameSettings(set({ categories: [...DEFAULT.categories].reverse() }), DEFAULT)).toBe(true);
    expect(sameSettings(PRESETS.longer, DEFAULT)).toBe(false);
  });
});
