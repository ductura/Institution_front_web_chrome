import { Schema, type Node as PmNode } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";

import { countClick, keysToRead, turnTipsOff } from "./shortcut-tip";
import { structureChange } from "./structure-change";

const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    heading: { group: "block", content: "text*" },
    paragraph: { group: "block", content: "text*" },
    table: { group: "block", atom: true },
    text: {},
  },
});
const h = (text: string) => schema.node("heading", null, schema.text(text));
const p = (text: string) => schema.node("paragraph", null, schema.text(text));
const doc = (...nodes: PmNode[]) => schema.node("doc", null, nodes);

describe("NAR-10 structure changes", () => {
  const one = h("Uvod"), two = h("Zaključak"), body = p("Rečenica."), table = schema.node("table");

  it("reads a removed table", () => {
    expect(structureChange(doc(one, table, body), doc(one, body))).toBe("tableRemoved");
  });

  it("reads a moved chapter", () => {
    expect(structureChange(doc(one, body, two), doc(two, one, body))).toBe("chapterMoved");
  });

  it("says nothing about typing, a renamed heading or a new table", () => {
    expect(structureChange(doc(one, body), doc(one, p("Druga.")))).toBeNull();
    expect(structureChange(doc(one, two), doc(h("Uvodni dio"), two))).toBeNull();
    expect(structureChange(doc(one), doc(one, table))).toBeNull();
  });
});

describe("NAR-10 shortcut tip", () => {
  const memory = () => {
    const kept = new Map<string, string>();
    return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } };
  };

  it("shows once, on the third click of a tool", () => {
    const store = memory();
    expect([1, 2, 3, 4].map(() => countClick(store, "Podebljano"))).toEqual([false, false, true, false]);
  });

  it("stays quiet after it was turned off", () => {
    const store = memory();
    turnTipsOff(store);
    expect([1, 2, 3].map(() => countClick(store, "Kurziv"))).toEqual([false, false, false]);
  });

  it("stays quiet where nothing can be stored", () => {
    const store = { getItem: () => null, setItem: () => { throw new Error("full"); } };
    expect([1, 2, 3].map(() => countClick(store, "Kurziv"))).toEqual([false, false, false]);
  });

  it("writes the keys of the person's own system", () => {
    expect(keysToRead("Control+Alt+M Meta+Alt+M", false)).toBe("Ctrl+Alt+M");
    expect(keysToRead("Control+Alt+M Meta+Alt+M", true)).toBe("⌘+Alt+M");
  });
});
