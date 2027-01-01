// ED-30 (P2-1a): which tool folds into "Više" next, and when the bar counts as wrapped.
import { describe, expect, it } from "vitest";

import type { CounterId } from "./counters";
import { FIT_WEIGHT, nextToFold, phoneToolbarActions, rowToolKey, spansRows, wrapsToSecondRow } from "./toolbar-fit";

describe("nextToFold", () => {
  const bar = ["undo", "redo", "bold", "italic", "bulletList", "quote"];

  it("folds the least needed tool first, as the prototype's fit()", () => {
    expect(nextToFold(bar, [])).toBe("redo");
    expect(nextToFold(bar, ["redo"])).toBe("quote");
    expect(nextToFold(bar, ["redo", "quote"])).toBe("bulletList");
    expect(nextToFold(bar, ["redo", "quote", "bulletList"])).toBe("italic");
  });

  it("keeps undo to the last", () => {
    expect(nextToFold(bar, ["redo", "quote", "bulletList", "italic", "bold"])).toBe("undo");
  });

  it("in the one top bar, folds the row's other tools before the editing group (ED-TRAKA-GORE)", () => {
    const row = ["undo", "redo", "bold", "italic", "marker", "bulletList", "row:cite", "row:comment", "row:insert", "row:find", "row:view", "row:export", "row:help"];
    const order: string[] = [];
    for (let next = nextToFold(row, [], true); next !== null; next = nextToFold(row, order, true)) order.push(next);
    expect(order.slice(0, 4)).toEqual(["row:help", "row:export", "row:view", "row:find"]);
    // STUD-3: Komentar and the marker are not in the package's row, so they fold before the editing group.
    expect(order.indexOf("row:comment")).toBeLessThan(order.indexOf("redo"));
    expect(order.slice(-3)).toEqual(["italic", "bold", "row:cite"]);
    expect(order.indexOf("redo")).toBeGreaterThan(order.indexOf("marker"));
  });

  it("ED-OGL-17: folds Ukloni oblikovanje, Indeks, Eksponent and Precrtano before every tool of the sample's default bar", () => {
    // model.js prefs.toolbar has none of the four; editor.css 587px hides .t-strike with the others.
    for (const inBar of [false, true]) {
      const tools = ["undo", "redo", "bold", "italic", "underline", "strike", "sub", "sup", "clean", "bulletList", "quote"];
      const order: string[] = [];
      for (let next = nextToFold(tools, [], inBar); next !== null; next = nextToFold(tools, order, inBar)) order.push(next);
      expect(order.slice(0, 4)).toEqual(["clean", "sub", "sup", "strike"]);
    }
  });

  it("has nothing left once every tool is folded", () => {
    expect(nextToFold(bar, bar)).toBeNull();
    expect(nextToFold([], [])).toBeNull();
  });

  it("gives a tool it does not know a middle weight", () => {
    expect(nextToFold(["undo", "newTool"], [])).toBe("newTool");
    expect(nextToFold(["redo", "newTool"], [])).toBe("redo");
  });
});

describe("the row's tools (ED-CIJELI, prototype TL weights)", () => {
  const row = ["undo", "bold", "italic", "row:cite", "row:comment", "row:hole", "row:insert", "row:find", "row:view", "row:export", "row:focus", "row:commands"];

  it("folds Fokus, Izvezi and Prikaz before any writing tool", () => {
    expect(nextToFold(row, [])).toBe("row:focus");
    expect(nextToFold(row, ["row:focus"])).toBe("row:export");
    expect(nextToFold(row, ["row:focus", "row:export"])).toBe("row:view");
    expect(nextToFold(row, ["row:focus", "row:export", "row:view"])).toBe("row:commands");
    expect(nextToFold(row, ["row:focus", "row:export", "row:view", "row:commands"])).toBe("italic");
  });

  it("keeps Navod and Umetni to the last (Komentar is not in the package's row)", () => {
    const left = ["row:focus", "row:export", "row:view", "row:commands", "italic", "bold", "row:hole", "row:find", "undo"];
    expect(nextToFold(row, left)).toBe("row:insert");
    expect(nextToFold(row, [...left, "row:insert"])).toBe("row:comment");
    expect(nextToFold(row, [...left, "row:insert", "row:comment"])).toBe("row:cite");
  });
});

describe("the one top bar's fold order (ED-TRAKA-GORE, always one row)", () => {
  const group = ["undo", "redo", "bold", "italic", "bulletList", "numberedList", "row:insert", "row:cite"];
  const rest = ["quote", "marker", "row:comment", "row:send", "row:find", "row:view", "row:export", "row:commands", "row:focus", "newTool"];
  it("folds every other tool before any tool of the editing group", () => {
    const folded: string[] = [];
    for (let i = 0; i < rest.length; i++) folded.push(nextToFold([...group, ...rest], folded, true)!);
    expect([...folded].sort()).toEqual([...rest].sort());
  });
  it("then folds the editing group too, B and Navod last, until nothing is left", () => {
    const folded = [...rest];
    for (let i = 0; i < group.length; i++) folded.push(nextToFold([...group, ...rest], folded, true)!);
    expect(folded.slice(-2)).toEqual(["bold", "row:cite"]);
    expect(nextToFold([...group, ...rest], folded, true)).toBeNull();
  });
});

describe("rowToolKey", () => {
  it("names a row tool by its data-tool and a counter by its id", () => {
    const el = (dataset: Record<string, string>) => ({ dataset }) as unknown as HTMLElement;
    expect(rowToolKey(el({ tool: "view" }))).toBe("row:view");
    expect(rowToolKey(el({ counter: "cntHole" }))).toBe("row:counter:cntHole");
  });

  it("gives every counter the prototype's weight, not the middle one", () => {
    const ids: CounterId[] = ["cntHole", "cntCmt", "cntSrc"];
    expect(ids.map((id) => FIT_WEIGHT[`row:counter:${id}`])).toEqual([58, 57, 56]);
  });
});

describe("spansRows", () => {
  it("is one row while every top agrees within a rounding, in any order", () => {
    expect(spansRows([7, 6, 6, 7])).toBe(false);
    expect(spansRows([])).toBe(false);
  });

  it("is two rows when any box sits lower, even the first one (Više is reordered to the end)", () => {
    expect(spansRows([40, 6, 6])).toBe(true);
    expect(spansRows([6, 6, 40])).toBe(true);
  });
});

describe("wrapsToSecondRow", () => {
  it("is one row while the tops agree within a rounding", () => {
    expect(wrapsToSecondRow([6, 6, 7, 6])).toBe(false);
    expect(wrapsToSecondRow([])).toBe(false);
  });

  it("is wrapped once a box sits lower than the first", () => {
    expect(wrapsToSecondRow([6, 6, 40])).toBe(true);
  });
});

describe("phoneToolbarActions", () => {
  it.each([320, 382])("moves redo to Više at %i px", (width) => {
    expect(phoneToolbarActions(width)).toEqual(["undo", "bold", "italic", "row:insert", "row:focus"]);
  });

  it.each([383, 390, 760])("leaves redo on the bar at %i px when it fits", (width) => {
    expect(phoneToolbarActions(width)).toEqual(["undo", "redo", "bold", "italic", "row:insert", "row:focus"]);
  });
});
