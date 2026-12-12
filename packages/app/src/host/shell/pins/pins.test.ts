import { describe, expect, it } from "vitest";

import { forgetAllPins, MAX_PINS, movePin, personKey, pinsKey, readPins, togglePin, writePins, type Pin } from "./pins";

function memory() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => { data.set(k, v); },
    removeItem: (k: string) => { data.delete(k); },
    key: (i: number) => [...data.keys()][i] ?? null,
    get length() { return data.size; },
    data,
  };
}

const pin = (n: number): Pin => ({ href: `/student/radni-prostor/${n}`, label: `Rad ${n}` });

describe("pins", () => {
  it("pins up to five places and unpins one that is pinned", () => {
    let pins: Pin[] = [];
    for (let n = 1; n <= 6; n++) pins = togglePin(pins, pin(n));
    expect(pins.map((p) => p.href)).toEqual(["/student/radni-prostor/1", "/student/radni-prostor/2", "/student/radni-prostor/3", "/student/radni-prostor/4", "/student/radni-prostor/5"]);
    expect(pins).toHaveLength(MAX_PINS);
    expect(togglePin(pins, pin(3)).map((p) => p.href)).toEqual(["/student/radni-prostor/1", "/student/radni-prostor/2", "/student/radni-prostor/4", "/student/radni-prostor/5"]);
  });

  it("keeps each person's pins apart and reads back what was written", () => {
    const store = memory();
    const a = pinsKey({ role: "student", institutionSlug: "ffzg", displayName: "Ana" }, store);
    const b = pinsKey({ role: "student", institutionSlug: "ffzg", displayName: "Iva" }, store);
    writePins(a, [pin(1)], store);
    expect(readPins(a, store)).toEqual([pin(1)]);
    expect(readPins(b, store)).toEqual([]);
  });

  it("keys the pins by role and an opaque id", () => {
    const store = memory();
    const ana = { role: "student", institutionSlug: "ffzg", displayName: "Ana Izmišljena" };
    const key = pinsKey(ana, store);
    expect(key.startsWith("ductura.pins.v1.student.")).toBe(true);
    expect(key).not.toMatch(/Ana|Izmi|ffzg/);
    expect(pinsKey(ana, store)).toBe(key);
    expect(pinsKey({ ...ana, role: "teacher" }, store)).not.toBe(key);
    expect(pinsKey(ana, memory())).not.toBe(key);
  });

  it("gives the bell the same opaque person, without the pins' prefix and without the name", () => {
    const store = memory();
    const ana = { role: "student", institutionSlug: "ffzg", displayName: "Ana Izmišljena" };
    const owner = personKey(ana, store);
    expect(pinsKey(ana, store)).toBe(`ductura.pins.v1.${owner}`);
    expect(owner).not.toMatch(/Ana|Izmi|ffzg/);
  });

  it("keeps the same key through the visit when the browser has no storage", () => {
    const ana = { role: "student", institutionSlug: "ffzg", displayName: "Ana Izmišljena" };
    const key = pinsKey(ana, null);
    expect(pinsKey(ana, null)).toBe(key);
    expect(key).not.toMatch(/Ana|Izmi|ffzg/);
  });

  it("ignores what is not a pin and never reads more than five", () => {
    const store = memory();
    store.setItem("k", JSON.stringify([{ href: "https://zlo.example", label: "x" }, { href: "/student/radni-prostor/1" }, ...[1, 2, 3, 4, 5, 6].map(pin)]));
    expect(readPins("k", store).map((p) => p.href)).toEqual(["/student/radni-prostor/1", "/student/radni-prostor/2", "/student/radni-prostor/3", "/student/radni-prostor/4", "/student/radni-prostor/5"]);
    store.setItem("k", "{not json");
    expect(readPins("k", store)).toEqual([]);
  });

  it("forgets every person's pins on sign-out and nothing else", () => {
    const store = memory();
    writePins(pinsKey({ role: "teacher", institutionSlug: null, displayName: "Marko" }, store), [pin(1)], store);
    writePins(pinsKey({ role: "student", institutionSlug: "x", displayName: "Ana" }, store), [pin(2)], store);
    store.setItem("ductura.reading.v1", "{}");
    forgetAllPins(store);
    expect([...store.data.keys()]).toEqual(["ductura.reading.v1"]);
  });

  it("moves a pin to a new place and keeps the order when the place is out of range", () => {
    const three = [pin(1), pin(2), pin(3)];
    expect(movePin(three, 2, 0).map((p) => p.href)).toEqual(["/student/radni-prostor/3", "/student/radni-prostor/1", "/student/radni-prostor/2"]);
    expect(movePin(three, 0, 1).map((p) => p.href)).toEqual(["/student/radni-prostor/2", "/student/radni-prostor/1", "/student/radni-prostor/3"]);
    expect(movePin(three, 0, 5)).toEqual(three);
  });
});
