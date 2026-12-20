// STE-ZAD-2: "Novo", "Sakrij gotove" and the own order of Moji zadaci.
import { describe, expect, it } from "vitest";

import { isPersonalNote } from "../../../../../../src/client/device-forget";
import {
  hiddenLine, inOwnOrder, moveBy, movedText, moveTo, newIds, readOrder, readSeen, TASKS_KEY_PREFIX, withoutDone, writeOrder, writeSeen,
} from "./desk-extras";

const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
};
const row = (id: string, kind = "zadatak") => ({ id, kind, title: `Zadatak ${id}` }) as { id: string; kind: "zadatak" | "predano"; title: string };

describe("Novo", () => {
  it("marks nothing the first time the list is shown here, then the open tasks not shown before", () => {
    const store = memory();
    const first = [row("a"), row("b")];
    expect(readSeen(store)).toBeNull();
    expect(newIds(first, readSeen(store))).toEqual(new Set());
    writeSeen(first, store);
    const next = [row("a"), row("b"), row("c"), row("d", "predano")];
    expect(newIds(next, readSeen(store))).toEqual(new Set(["c"]));
    writeSeen(next, store);
    expect(newIds(next, readSeen(store))).toEqual(new Set());
  });

  it("keeps only the tasks there are and trusts no broken store", () => {
    const store = memory();
    writeSeen([row("a"), row("b")], store);
    writeSeen([row("b")], store);
    expect(readSeen(store)).toEqual(new Set(["b"]));
    for (const raw of ["{", "{}", "[1]", '[""]', JSON.stringify(Array.from({ length: 1001 }, (_, i) => `x${i}`))]) {
      store.data.set(`${TASKS_KEY_PREFIX}seen`, raw);
      expect(readSeen(store), raw.slice(0, 10)).toBeNull();
    }
    expect(readSeen({ getItem: () => { throw new Error("blokirano"); }, setItem: () => {} })).toBeNull();
    expect(() => writeSeen([row("a")], { getItem: () => null, setItem: () => { throw new Error("puno"); } })).not.toThrow();
  });

  it("keeps what was shown and the own order as the person's own notes, put aside at sign-out", () => {
    expect(isPersonalNote(`${TASKS_KEY_PREFIX}seen`)).toBe(true);
    expect(isPersonalNote(`${TASKS_KEY_PREFIX}order`)).toBe(true);
  });
});

describe("Sakrij gotove", () => {
  it("hides the submitted works and counts them for one line", () => {
    const rows = [row("a"), row("b", "predano"), row("c", "predano")];
    expect(withoutDone(rows, false)).toEqual({ rows, hidden: 0 });
    expect(withoutDone(rows, true)).toEqual({ rows: [row("a")], hidden: 2 });
    expect([hiddenLine(0), hiddenLine(1), hiddenLine(3), hiddenLine(7), hiddenLine(21)]).toEqual([null, "1 gotov", "3 gotova", "7 gotovih", "21 gotov"]);
  });
});

describe("own order", () => {
  const rows = [row("a"), row("b"), row("c"), row("d")];

  it("puts the placed tasks first, then the rest as they came, passing over tasks that are gone", () => {
    expect(inOwnOrder(rows, []).map((r) => r.id)).toEqual(["a", "b", "c", "d"]);
    expect(inOwnOrder(rows, ["c", "gone", "a"]).map((r) => r.id)).toEqual(["c", "a", "b", "d"]);
  });

  it("moves by dragging and by one place, clamped, and leaves an unknown id alone", () => {
    expect(moveTo(rows, [], "d", 0)).toEqual(["d", "a", "b", "c"]);
    expect(moveTo(rows, ["c", "a"], "b", 1)).toEqual(["c", "b", "a", "d"]);
    expect(moveTo(rows, [], "a", 99)).toEqual(["b", "c", "d", "a"]);
    expect(moveTo(rows, ["c"], "x", 0)).toEqual(["c"]);
    expect(moveBy(rows, [], "c", -1)).toEqual(["a", "c", "b", "d"]);
    expect(moveBy(rows, [], "a", -1)).toEqual(["a", "b", "c", "d"]);
    expect(moveBy(rows, [], "d", 1)).toEqual(["a", "b", "c", "d"]);
  });

  it("says where a task went and keeps the order in the store", () => {
    const order = moveBy(rows, [], "c", -1);
    expect(movedText(rows, order, "c")).toBe("Zadatak c je sada na mjestu 2 od 4.");
    expect(movedText(rows, order, "x")).toBeNull();
    const store = memory();
    expect(readOrder(store)).toEqual([]);
    writeOrder(order, store);
    expect(readOrder(store)).toEqual(order);
  });
});
