import { describe, expect, it } from "vitest";

import { forgetPins, NOTICES_PREFIX, PINS_PREFIX } from "./device-pins";

function memory(keys: string[]) {
  const data = new Map(keys.map((k) => [k, "x"]));
  return {
    key: (i: number) => [...data.keys()][i] ?? null,
    removeItem: (k: string) => { data.delete(k); },
    get length() { return data.size; },
    data,
  };
}

describe("forgetPins", () => {
  it("removes every pin this browser keeps and nothing else", () => {
    const store = memory([`${PINS_PREFIX}salt`, `${PINS_PREFIX}student.abc`, `${PINS_PREFIX}teacher.def`, "ductus-session-current"]);
    forgetPins(store);
    expect([...store.data.keys()]).toEqual(["ductus-session-current"]);
  });

  it("removes the notification bell's stored choices too, of every person", () => {
    const store = memory([`${NOTICES_PREFIX}skriveno`, `${NOTICES_PREFIX}odgodeno:p1`, "ductura.tema"]);
    forgetPins(store);
    expect([...store.data.keys()]).toEqual(["ductura.tema"]);
  });

  it("does nothing without storage, or when storage throws", () => {
    expect(() => forgetPins(null)).not.toThrow();
    expect(() => forgetPins({ key: () => { throw new Error("blocked"); }, removeItem: () => {}, length: 1 })).not.toThrow();
  });
});
