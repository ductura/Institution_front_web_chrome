// REP-5: the display preference and the small helpers behind the replay window.
import { describe, expect, it } from "vitest";

import { changeKindOf, parseDisplay, shorten } from "./display";

describe("display helpers", () => {
  it("keeps a known choice and falls back to the default for anything else", () => {
    expect(parseDisplay("{\"frame\":\"light\",\"zoom\":1.3}")).toEqual({ frame: "light", zoom: 1.3 });
    expect(parseDisplay("{\"frame\":\"neon\",\"zoom\":7}")).toEqual({ frame: "dark", zoom: 1 });
    expect(parseDisplay("not json")).toEqual({ frame: "dark", zoom: 1 });
    expect(parseDisplay(null)).toEqual({ frame: "dark", zoom: 1 });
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
