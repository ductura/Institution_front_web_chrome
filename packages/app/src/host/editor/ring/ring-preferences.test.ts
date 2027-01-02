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

it("keeps a column alignment favourite out of older tables", () => {
  const prefs = cleanPreferences({ cell: ["column-align", "align-right", "column-add"] });
  const align = item("column-align");
  expect(favourites({ ...cell, items: [...cell.items, align] }, prefs)).toEqual([align, item("column-add")]);
  expect(favourites(cell, prefs)).toEqual([item("column-add")]);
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

it("keeps five choices plus All per place, resolving cell shortcuts only from the current removal menu", () => {
  const fullLine = { ...line, items: [...line.items, item("formula"), item("list")] };
  const cellWith = (...ids: string[]) => ({ ...cell, items: [item("row-add"), item("column-add"), { ...item("remove"), items: ids.map(item) }] });
  const fullCell = cellWith("row-remove", "column-remove", "table-remove");
  const prefs = cleanPreferences({
    text: ["heading", "bold", "italic", "list", "mark"],
    line: ["table", "image", "list", "formula", "heading"],
    cell: ["column-remove", "row-remove", "column-add", "row-add", "remove"],
  });
  const ids = (tools: RingTools) => firstRing(tools, prefs).map(x => x.id);
  expect(ids(text)).toEqual(["heading", "bold", "italic", "list", "mark", ALL]);
  expect(ids(fullLine)).toEqual(["table", "image", "list", "formula", "heading", ALL]);
  expect(ids(fullCell)).toEqual(["column-remove", "row-remove", "column-add", "row-add", "remove", ALL]);
  expect(firstRing(fullCell, {}).map(x => x.id)).toEqual(["row-add", "column-add", "remove", ALL]);
  expect(ids(cellWith("column-remove", "table-remove"))).not.toContain("row-remove");
  expect(ids(cellWith("row-remove", "table-remove"))).not.toContain("column-remove");
  expect(ids(fullCell)).not.toContain("table-remove");
  expect(firstRing(fullCell, prefs).at(-1)?.items?.map(x => x.id)).toEqual(["row-add", "column-add", "remove", CUSTOMISE]);
});

it("offers the table grid among all tools and allows pinning it only on an empty line", () => {
  const full = { ...line, items: ["heading", "table", "image", "formula", "list", "table-grid"].map(item) };
  const initial = firstRing(full, {});
  expect(favourites({ ...line, items: [...line.items, item("table-grid")] }, {})).toEqual(line.items);
  expect(initial.map(x => x.id)).toEqual(["heading", "table", "image", "formula", "list", ALL]);
  expect(initial.at(-1)?.items?.map(x => x.id)).toContain("table-grid");
  const prefs = cleanPreferences({ line: ["table-grid"], text: ["table-grid"], cell: ["table-grid"] });
  expect(prefs).toEqual({ line: ["table-grid"] });
  expect(firstRing(full, prefs).map(x => x.id)).toEqual(["table-grid", ALL]);
  expect(favourites(line, prefs)).toEqual(line.items);
});

// ED-POB-103
it("puts the profile's formula first, keeps it out without one, and lets the student's choice win", () => {
  const line: RingTools = { range: { from: 1, to: 1 }, items: ["heading", "table", "image", "formula", "list"].map(item) };
  const ids = (tools: RingTools, prefs = {}) => favourites(tools, prefs).map(x => x.id);
  expect(ids(line)).toEqual(["heading", "table", "image", "formula", "list"]);
  expect(ids({ ...line, profileTools: ["formula", "code"] })).toEqual(["formula", "heading", "table", "image", "list"]);
  expect(ids({ ...line, profileTools: [] })).toEqual(["heading", "table", "image", "list"]);
  expect(ids({ ...line, profileTools: [] }, { line: ["formula", "table"] })).toEqual(["formula", "table"]);
  expect(ids({ ...line, workType: "master_thesis" })).toEqual(["heading", "table", "image", "list", "formula"]);
  expect(ids({ ...line, workType: "essay", profileTools: ["formula"] })).toEqual(["formula", "heading", "list", "image", "table"]);
  expect(ids({ ...line, workType: "essay" }, { line: ["table", "heading"] })).toEqual(["table", "heading"]);
});
