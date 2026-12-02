import { describe, expect, it } from "vitest";

import { consulted, readKeep, toggleKeep, writeKeep } from "./source-keep";

const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };

describe("source keep (consulted literature)", () => {
  it("toggles, persists per work and ignores a damaged store", () => {
    const store = memory();
    const on = toggleKeep({}, "s1");
    expect(on).toEqual({ s1: true });
    writeKeep("d1", on, store);
    expect(readKeep("d1", store)).toEqual({ s1: true });
    expect(readKeep("d2", store)).toEqual({});
    expect(toggleKeep(on, "s1")).toEqual({});
    store.setItem("ductura.editor.source-keep:d3", "[1]");
    expect(readKeep("d3", store)).toEqual({});
    store.setItem("ductura.editor.source-keep:d4", "{{");
    expect(readKeep("d4", store)).toEqual({});
  });
  it("lists only kept sources that are still not cited", () => {
    const list = [{ id: "a", places: [] }, { id: "b", places: [1] }, { id: "c", places: [] }];
    expect(consulted(list, { a: true, b: true }).map((s) => s.id)).toEqual(["a"]);
  });
});
