import { describe, expect, it } from "vitest";

import { commentsHr as t } from "./messages.hr";
import { MARGIN_CARD_MAX, MARGIN_CARD_MIN, marginCardWidth, roomRightOfSheet, shortQuote, stackTops } from "./margin-cards";

describe("marginCardWidth", () => {
  it("gives no card when there is too little room beside the sheet", () => {
    expect(marginCardWidth(MARGIN_CARD_MIN - 1)).toBeNull();
    expect(marginCardWidth(36)).toBeNull();
    expect(marginCardWidth(Number.NaN)).toBeNull();
  });
  it("fits the card to the room up to its widest", () => {
    expect(marginCardWidth(MARGIN_CARD_MIN)).toBe(MARGIN_CARD_MIN);
    expect(marginCardWidth(230.7)).toBe(230);
    expect(marginCardWidth(900)).toBe(MARGIN_CARD_MAX);
  });
  it("measures the room from the sheet to the stage edge", () => {
    expect(roomRightOfSheet(1000, 1300)).toBe(284);
  });
});

describe("stackTops", () => {
  it("keeps each card level with its anchor when they do not meet", () => {
    const tops = stackTops([{ id: "a", anchorTop: 100, height: 80 }, { id: "b", anchorTop: 400, height: 80 }]);
    expect(tops.get("a")).toBe(100);
    expect(tops.get("b")).toBe(400);
  });
  it("stacks overlapping cards downward, in the order of the text", () => {
    const tops = stackTops([
      { id: "c", anchorTop: 130, height: 50 },
      { id: "a", anchorTop: 100, height: 80 },
      { id: "b", anchorTop: 110, height: 40 },
    ], 8);
    expect(tops.get("a")).toBe(100);
    expect(tops.get("b")).toBe(188);
    expect(tops.get("c")).toBe(236);
  });
  it("never lets two cards overlap and never lifts a card above its anchor", () => {
    const items = Array.from({ length: 6 }, (_, i) => ({ id: `k${i}`, anchorTop: 50 + i * 5, height: 60 }));
    const tops = stackTops(items, 4);
    let bottom = -Infinity;
    for (const item of items) {
      const top = tops.get(item.id)!;
      expect(top).toBeGreaterThanOrEqual(item.anchorTop);
      expect(top).toBeGreaterThanOrEqual(bottom);
      bottom = top + item.height;
    }
  });
  it("breaks a tie on the same line by id, so the order is stable", () => {
    const tops = stackTops([{ id: "z", anchorTop: 10, height: 20 }, { id: "m", anchorTop: 10, height: 20 }], 0);
    expect(tops.get("m")).toBe(10);
    expect(tops.get("z")).toBe(30);
  });
});

describe("shortQuote", () => {
  it("keeps a short quote and collapses whitespace", () => {
    expect(shortQuote("  dva \n  retka ")).toBe("dva retka");
  });
  it("cuts a long quote with an ellipsis within the limit", () => {
    const out = shortQuote("riječ ".repeat(40), 20);
    expect([...out].length).toBeLessThanOrEqual(20);
    expect(out.endsWith("…")).toBe(true);
  });
});

describe("margin texts", () => {
  it("names the marker and the actions in Croatian facts, without a middle dot", () => {
    expect(t.margin.marker).toBe("Komentar uz ovaj dio");
    expect(t.margin.openSources).toBe("Otvori izvore");
    expect(t.margin.showInText).toBe("Prikaži u tekstu");
    for (const text of Object.values(t.margin)) expect(text).not.toContain("·");
  });
});
