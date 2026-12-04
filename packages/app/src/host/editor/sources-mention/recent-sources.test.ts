import { describe, expect, it } from "vitest";

import { readRecent, recentFirst, rememberRecent } from "./recent-sources";

const memory = () => {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
};
const list = ["a", "b", "c", "d", "e"].map((id) => ({ id }));

describe("recent sources in the @ menu", () => {
  it("puts the last cited first and keeps the rest in order", () => {
    expect(recentFirst(list, ["c", "a"]).map((s) => s.id)).toEqual(["c", "a", "b", "d", "e"]);
  });
  it("leaves a short list or an empty history alone", () => {
    expect(recentFirst(list.slice(0, 3), ["c"]).map((s) => s.id)).toEqual(["a", "b", "c"]);
    expect(recentFirst(list, []).map((s) => s.id)).toEqual(["a", "b", "c", "d", "e"]);
  });
  it("remembers five at most, newest first, once each", () => {
    const store = memory();
    for (const id of ["a", "b", "c", "d", "e", "f", "c"]) rememberRecent(store, "w", id);
    expect(readRecent(store, "w")).toEqual(["c", "f", "e", "d", "b"]);
  });
  it("survives a missing or broken store", () => {
    expect(readRecent(null, "w")).toEqual([]);
    expect(rememberRecent(null, "w", "a")).toEqual(["a"]);
    expect(readRecent({ getItem: () => "{" }, "w")).toEqual([]);
  });
});
