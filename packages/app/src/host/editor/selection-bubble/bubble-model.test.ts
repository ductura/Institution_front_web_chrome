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
  it("goes above on a narrow sheet when there is no room below, so the words stay free", () => {
    const narrow = { left: 0, top: 100, width: 390, bottom: 780 };
    expect(bubblePlace({ left: 100, top: 720, width: 40, bottom: 740 }, { width: 370, height: 160 }, narrow).top).toBe(554);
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

describe("bubbleActions by what is selected (ED-POB-01)", () => {
  const base = { editable: true, text: "označeni tekst", inQuote: false, footnote: true } as const;
  const general = ["bold", "italic", "cite", "stash", "clipboard", "comment"];

  it("puts the link's own actions first, without opening an address that may not be followed", () => {
    expect(bubbleActions({ ...base, link: { opens: true } })).toEqual(["openLink", "removeLink", ...general]);
    expect(bubbleActions({ ...base, link: { opens: false } })).toEqual(["removeLink", ...general]);
  });

  it("offers what the words of a heading take, never a citation", () => {
    expect(bubbleActions({ ...base, place: "heading2" })).toEqual(["heading.level3", "bold", "italic", "stash", "clipboard", "comment"]);
    expect(bubbleActions({ ...base, place: "heading3" })).toEqual(["heading.level2", "bold", "italic", "stash", "clipboard", "comment"]);
    expect(bubbleActions({ ...base, place: "heading1" })).toEqual(["bold", "italic", "stash", "clipboard", "comment"]);
  });

  it("offers the way out of a quote and of a list", () => {
    expect(bubbleActions({ ...base, place: "quote" })).toEqual(["quote.back", ...general]);
    expect(bubbleActions({ ...base, place: "list" })).toEqual(["list.leave", ...general]);
  });

  it("stands over a chosen object with its actions only, and never in a locked work", () => {
    const object = { opens: true, table: false };
    expect(bubbleActions({ ...base, text: "", object })).toEqual(["openObject", "removeObject"]);
    expect(bubbleActions({ ...base, text: "", object: { opens: false, table: true } })).toEqual(["tableToText", "removeObject"]);
    expect(bubbleActions({ ...base, editable: false, object })).toBeNull();
  });
});
