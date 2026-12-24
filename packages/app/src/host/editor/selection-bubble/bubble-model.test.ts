import { describe, expect, it } from "vitest";

import { findForbiddenTerms } from "../../../../../../scripts/forbidden-terms/terms.ts";
import { bubbleActions, bubblePlace } from "./bubble-model";
import { selectionBubbleHr } from "./messages.hr";

const base = { editable: true, text: "označeno", inQuote: false, footnote: true };

describe("bubbleActions", () => {
  it("offers the sample's buttons in its order (ED-OGL-3)", () => {
    expect(bubbleActions(base)).toEqual(["bold", "italic", "cite", "stash", "clipboard", "comment"]);
  });
  it("stays hidden for a read-only work or a selection of spaces alone", () => {
    expect(bubbleActions({ ...base, editable: false })).toBeNull();
    expect(bubbleActions({ ...base, text: "   " })).toBeNull();
    expect(bubbleActions({ ...base, text: "" })).toBeNull();
  });
  it("shows for one or two letters (ED-ODABIR-KRATKI)", () => {
    expect(bubbleActions({ ...base, text: "i" })).not.toBeNull();
    expect(bubbleActions({ ...base, text: " na " })).not.toBeNull();
  });
  it("no longer offers quote or footnote, which stay in the right-click menu and the palette", () => {
    expect(bubbleActions({ ...base, inQuote: true, footnote: false })).toEqual(["bold", "italic", "cite", "stash", "clipboard", "comment"]);
  });
});

describe("bubblePlace", () => {
  const size = { width: 200, height: 38 };
  // The sheet between the two columns, under the tools.
  const sheet = { left: 240, top: 120, width: 720, bottom: 780 };
  it("stands 6 px above the selection, centred on it", () => {
    expect(bubblePlace({ left: 500, top: 300, width: 100, bottom: 320 }, size, sheet)).toEqual({ left: 450, top: 256 });
  });
  it("goes below when there is no room above or on a narrow sheet", () => {
    expect(bubblePlace({ left: 500, top: 130, width: 100, bottom: 150 }, size, sheet).top).toBe(160);
    expect(bubblePlace({ left: 100, top: 300, width: 100, bottom: 320 }, size, { left: 0, top: 0, width: 600, bottom: 800 }).top).toBe(330);
  });
  it("never leaves the sheet for a column, the tools or the bottom bar", () => {
    expect(bubblePlace({ left: 250, top: 300, width: 10, bottom: 320 }, size, sheet).left).toBe(248);
    expect(bubblePlace({ left: 940, top: 300, width: 10, bottom: 320 }, size, sheet).left).toBe(752);
    expect(bubblePlace({ left: 500, top: 90, width: 10, bottom: 100 }, size, sheet).top).toBe(128);
    expect(bubblePlace({ left: 500, top: 90, width: 10, bottom: 900 }, size, sheet).top).toBe(734);
  });
});

describe("selection bubble text", () => {
  it("has no forbidden terms", () => {
    expect(findForbiddenTerms(JSON.stringify(selectionBubbleHr))).toEqual([]);
  });
});
