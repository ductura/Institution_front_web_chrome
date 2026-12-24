// ED-17 (NF2-P15): how much a restore changes. The change itself is `compareWithCurrent` read from the text now to the version.
import type { DiffPart } from "@ductura/ui";
import { describe, expect, it } from "vitest";

import { compareWithCurrent } from "../../../editor/work-history/compare-current";
import type { TextBlock } from "../../time-machine/model";
import { changedParagraphs, paragraphs } from "./restore-diff";

const text = (...blocks: string[]): TextBlock[] => blocks.map((value) => ({ kind: "paragraph", text: value }));

const marked = (parts: readonly DiffPart[], kind: DiffPart["kind"]) => parts.filter((part) => part.kind === kind).map((part) => part.text).join(" ");

describe("the change a restore makes", () => {
  it("reads from the text now to the version: what the text now has more is taken out, what it lacks comes back", () => {
    const change = compareWithCurrent(text("Uvod ostaje.", "Posve novi odlomak."), text("Uvod ostaje.", "Ranija završna misao."));
    expect(marked(change.parts, "removed")).toBe("Posve novi odlomak.");
    expect(marked(change.parts, "added")).toBe("Ranija završna misao.");
    expect(changedParagraphs(change.blocks)).toEqual({ added: "1 odlomak", removed: "1 odlomak" });
  });

  it("counts a changed paragraph on both sides and names only the side that has something", () => {
    const now = text("Ogledni prvi odlomak ostaje sličan.", "Drugi.", "Treći koji nestaje.");
    const change = compareWithCurrent(now, text("Ogledni prvi odlomak ostaje isti.", "Drugi."));
    expect(changedParagraphs(change.blocks)).toEqual({ added: "1 odlomak", removed: "2 odlomka" });
    expect(changedParagraphs(compareWithCurrent(text("Prvi.", "Drugi."), text("Prvi.")).blocks)).toEqual({ removed: "1 odlomak" });
    expect(changedParagraphs(compareWithCurrent(text("Prvi."), text("Prvi.")).blocks)).toEqual({});
  });

  it("names paragraphs in Croatian", () => {
    expect([0, 1, 2, 4, 5, 11, 12, 21, 22, 112].map(paragraphs)).toEqual([
      "0 odlomaka", "1 odlomak", "2 odlomka", "4 odlomka", "5 odlomaka", "11 odlomaka", "12 odlomaka", "21 odlomak", "22 odlomka", "112 odlomaka",
    ]);
  });
});
