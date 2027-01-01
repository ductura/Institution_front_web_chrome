import { describe, expect, it } from "vitest";

import { addItem, changeItems, keyFor, MAX_ITEM_LENGTH, MAX_ITEMS, readItems } from "./send-checklist";

const store = () => {
  const rows = new Map<string, string>();
  return { rows, getItem: (k: string) => rows.get(k) ?? null, setItem: (k: string, v: string) => void rows.set(k, v) };
};

describe("IDE-S8 send checklist", () => {
  it("keeps one list per person and only the texts", () => {
    const s = store();
    changeItems(s, "a", (rows) => addItem(rows, "  Sažetak  ", "1"));
    expect(readItems(s, "a")).toEqual([{ id: "1", text: "Sažetak" }]);
    expect(readItems(s, "b")).toEqual([]);
    expect(s.rows.get(keyFor("a"))).toBe('[{"id":"1","text":"Sažetak"}]');
  });

  it("changes what is stored now, not an older copy", () => {
    const s = store();
    changeItems(s, "a", (rows) => addItem(rows, "prva", "1"));
    s.setItem(keyFor("a"), JSON.stringify([...readItems(s, "a"), { id: "2", text: "druga kartica" }]));
    expect(changeItems(s, "a", (rows) => rows.filter((r) => r.id !== "1"))).toEqual([{ id: "2", text: "druga kartica" }]);
  });

  it("ignores an empty item and stops at the limits", () => {
    expect(addItem([], "   ", "1")).toEqual([]);
    expect(addItem([], "x".repeat(MAX_ITEM_LENGTH + 5), "1")[0]!.text).toHaveLength(MAX_ITEM_LENGTH);
    const full = Array.from({ length: MAX_ITEMS }, (_, i) => ({ id: String(i), text: "t" }));
    expect(addItem(full, "još", "x")).toHaveLength(MAX_ITEMS);
  });

  it("never treats a broken record as an empty list, so it is not overwritten", () => {
    const s = store();
    s.setItem(keyFor("a"), "{}");
    expect(() => changeItems(s, "a", (rows) => rows)).toThrow();
    expect(s.rows.get(keyFor("a"))).toBe("{}");
  });
});
