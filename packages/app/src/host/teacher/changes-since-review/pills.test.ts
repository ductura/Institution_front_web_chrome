import { describe, expect, it } from "vitest";

import { matchesPill, pillCounts, type ChangeItem } from "./model";

const item = (key: string, change: ChangeItem["change"], text: string): ChangeItem => ({
  key, label: change, change, block: { kind: "paragraph", text, change: change === "added" || change === "removed" ? change : "unchanged" },
});

const items = [
  item("0", "unchanged", "Uvodni odlomak o digitalnim platformama."),
  item("1", "added", "Novi odlomak s ogranicenjima istrazivanja."),
  item("2", "removed", "Stari odlomak o digitalnim platformama."),
  item("3", "added", "Drugi novi odlomak."),
];
const quotes = { open: ["digitalnim platformama"], answered: ["ogranicenjima"] };

describe("changes list filters (NAST-3)", () => {
  it("counts changed blocks per filter, unchanged ones never", () => {
    expect(pillCounts(items, quotes)).toEqual({ all: 3, related: 1, added: 2, removed: 1, incoming: 1 });
  });

  it("'Uz komentare' keeps only changed blocks holding a comment quote", () => {
    expect(items.filter((i) => matchesPill(i, "related", quotes)).map((i) => i.key)).toEqual(["2"]);
  });

  it("'Dodano' and 'Uklonjeno' follow the kind of change; 'Sve izmjene' keeps everything", () => {
    expect(items.filter((i) => matchesPill(i, "added", quotes)).map((i) => i.key)).toEqual(["1", "3"]);
    expect(items.filter((i) => matchesPill(i, "removed", quotes)).map((i) => i.key)).toEqual(["2"]);
    expect(items.filter((i) => matchesPill(i, "all", quotes))).toHaveLength(4);
  });

  it('"Odgovori" keeps changed blocks of comments the student answered', () => {
    expect(items.filter((i) => matchesPill(i, "incoming", quotes)).map((i) => i.key)).toEqual(["1"]);
  });

  it("no quotes means nothing is related", () => {
    expect(pillCounts(items, { open: [], answered: [] }).related).toBe(0);
  });
});
