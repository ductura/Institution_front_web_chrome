import { afterEach, expect, it, vi } from "vitest";
import type { RingItem } from "@ductura/ui";
import type { RingTools } from "./ring-tools";
import { ALL, CUSTOMISE, chooseSlot, cleanPreferences, favourites, firstRing, readPreferences, savePreferences } from "./ring-preferences";

const item = (id: string): RingItem => ({ id, label: id, sample: { text: id } });
const heading = { ...item("heading"), items: [item("h1"), item("h2")] };
const text: RingTools = { range: { from: 1, to: 5 }, items: [...["bold", "italic", "underline", "mark", "list"].map(item), heading] };
const line: RingTools = { range: { from: 1, to: 1 }, items: [heading, item("table"), item("image")] };
const cell: RingTools = { range: text.range, cell: { row: 0, column: 0 }, items: ["row-add", "column-add", "remove"].map(item) };

afterEach(() => { vi.unstubAllGlobals(); });

it("keeps at most five distinct known actions per place and never writes sheet content", () => {
  expect(cleanPreferences({
    text: ["fake", null, "row-add", "italic", "italic", "bold", "mark", "heading", "list", "underline"],
    line: ["image", "bold", "h1"], cell: ["heading", "column-add"], title: "not for storage",
  })).toEqual({ text: ["italic", "bold", "mark", "heading", "list"], line: ["image"], cell: ["column-add"] });
  expect(cleanPreferences(null)).toEqual({});
});

it("uses the current offer, including original submenus, even when a chosen tool becomes unavailable", () => {
  const ring = firstRing(text, {});
  expect(ring.map(x => x.id)).toEqual(["bold", "italic", "underline", "mark", "list", ALL]);
  expect(ring[5]!.items![5]).toBe(heading);
  expect(ring[5]!.items![6]!.id).toBe(CUSTOMISE);
  const old = { ...text, items: [item("bold"), item("italic"), heading] };
  expect(favourites(old, { text: ["underline", "heading"] })).toEqual([heading]);
  expect(favourites(old, { text: ["underline"] })).toEqual(old.items);
  expect(firstRing(old, { text: ["bold"] })[1]!.items!.map(x => x.id)).toEqual(["bold", "italic", "heading", CUSTOMISE]);
});

it("swaps a repeated choice and leaves unused slots available", () => {
  expect(chooseSlot(["bold", "italic", ""], 0, "italic")).toEqual(["italic", "bold", ""]);
  expect(chooseSlot(["bold", "italic", ""], 2, "bold")).toEqual(["", "italic", "bold"]);
  expect(chooseSlot(["bold", "italic"], 0, "")).toEqual(["", "italic"]);
});

it("persists choices independently, resetting only this place even after another tab changed a different one", () => {
  let raw = "{broken";
  vi.stubGlobal("localStorage", { getItem: () => raw, setItem: (_key: string, value: string) => { raw = value; } });
  expect(readPreferences()).toEqual({});
  const before = savePreferences("text", ["heading", "private text"], {});
  expect(raw).not.toContain("private text");
  savePreferences("line", ["image"], before);
  savePreferences("cell", ["column-add"], before);
  const prefs = readPreferences();
  expect(favourites(text, prefs)).toEqual([heading]);
  expect(favourites(line, prefs)).toEqual([item("image")]);
  expect(favourites(cell, prefs)).toEqual([item("column-add")]);
  savePreferences("line", [], before);
  expect(readPreferences()).toEqual({ text: ["heading"], cell: ["column-add"] });
});

it("retains in-memory choices if storage is blocked", () => {
  vi.stubGlobal("localStorage", { getItem: () => { throw new Error("blocked"); } });
  const current = savePreferences("cell", ["remove"], { line: ["table"] });
  expect(current).toEqual({ cell: ["remove"], line: ["table"] });
  vi.stubGlobal("localStorage", { getItem: () => "{}", setItem: () => { throw new Error("quota"); } });
  expect(savePreferences("text", ["bold"], current)).toEqual({ ...current, text: ["bold"] });
});
