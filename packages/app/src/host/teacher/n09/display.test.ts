// REP-5: the display preference and the small helpers behind the replay window.
import { describe, expect, it } from "vitest";

import { changeKindOf, PALETTES, parseDisplay, shorten } from "./display";

describe("display helpers", () => {
  it("keeps a known choice and falls back to the default for anything else", () => {
    expect(parseDisplay("{\"frame\":\"light\",\"zoom\":1.3}")).toEqual({ frame: "light", zoom: 1.3, palette: "graphite" });
    expect(parseDisplay("{\"frame\":\"neon\",\"zoom\":7,\"palette\":\"unknown\"}")).toEqual({ frame: "dark", zoom: 1, palette: "graphite" });
    expect(parseDisplay("not json")).toEqual({ frame: "dark", zoom: 1, palette: "graphite" });
    expect(parseDisplay(null)).toEqual({ frame: "dark", zoom: 1, palette: "graphite" });
  });

  it("keeps each prototype palette without retaining document content or unrelated preferences", () => {
    for (const palette of PALETTES) {
      expect(parseDisplay({ palette, frame: "light", zoom: 1.15, document: "Ogledni sadržaj", sessionTag: "example" }))
        .toEqual({ palette, frame: "light", zoom: 1.15 });
    }
  });

  it("shortens long text with an ellipsis and leaves short text alone", () => {
    expect(shorten("kratko")).toBe("kratko");
    expect(shorten("a ".repeat(60), 10)).toHaveLength(10);
    expect(shorten("a ".repeat(60), 10).endsWith("…")).toBe(true);
  });

  it("names a change by what it takes out and puts in", () => {
    expect(changeKindOf("a", "b", false)).toBe("replace");
    expect(changeKindOf("a", "", false)).toBe("remove");
    expect(changeKindOf("", "b", true)).toBe("paste");
    expect(changeKindOf("", "b", false)).toBe("insert");
  });
});
