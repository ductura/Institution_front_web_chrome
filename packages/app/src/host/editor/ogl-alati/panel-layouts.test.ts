import { describe, expect, it, vi } from "vitest";

import { chooseSlot, defaultState, loadPanels, movePanel, PANELS_KEY, parseState, presetsFor, resetDevice, savePanels, serialize, setPanel } from "./panel-layouts";

const catalog = { left: ["structure", "notes", "library", "outline", "stats"], right: ["work", "mentor", "sources", "check"] };

describe("panel layouts", () => {
  it("has three presets and the work panel is in every one", () => {
    const presets = presetsFor(catalog);
    expect(presets).toHaveLength(3);
    for (const p of presets) expect(p.right).toContain("work");
    expect(presets[2]?.left).toEqual(catalog.left);
  });
  it("turns panels on and off, but never the work panel", () => {
    let s = defaultState(catalog);
    s = setPanel(s, "desktop", 0, "left", "stats", true, catalog);
    expect(s.desktop.slots[0].left).toContain("stats");
    s = setPanel(s, "desktop", 0, "left", "stats", false, catalog);
    expect(s.desktop.slots[0].left).not.toContain("stats");
    const kept = setPanel(s, "desktop", 0, "right", "work", false, catalog);
    expect(kept).toBe(s);
  });
  it("keeps the layouts of the two devices apart", () => {
    const s = setPanel(defaultState(catalog), "mobile", 1, "left", "stats", true, catalog);
    expect(s.mobile.slots[1].left).toContain("stats");
    expect(s.desktop.slots[1].left).not.toContain("stats");
  });
  it("moves a panel within its side and stops at the ends", () => {
    const s = defaultState(catalog);
    const moved = movePanel(s, "desktop", 2, "left", "notes", -1);
    expect(moved.desktop.slots[2].left.slice(0, 2)).toEqual(["notes", "structure"]);
    expect(movePanel(moved, "desktop", 2, "left", "notes", -1)).toBe(moved);
  });
  it("chooses the active layout and resets a device to the presets", () => {
    let s = chooseSlot(defaultState(catalog), "desktop", 2);
    s = setPanel(s, "desktop", 2, "left", "stats", false, catalog);
    expect(s.desktop.active).toBe(2);
    s = resetDevice(s, "desktop", catalog);
    expect(s.desktop).toEqual(defaultState(catalog).desktop);
  });
  it("saves per device and reads the same back", () => {
    const store: Record<string, string> = {};
    const s = setPanel(defaultState(catalog), "desktop", 0, "left", "library", true, catalog);
    savePanels(s, { setItem: (k, v) => { store[k] = v; } });
    expect(store[PANELS_KEY]).toBe(serialize(s));
    expect(loadPanels(catalog, { getItem: (k) => store[k] ?? null })).toEqual(s);
  });
  it("drops unknown panels and duplicates, and falls back on damaged data", () => {
    const raw = JSON.stringify({ desktop: { active: 1, 0: { left: ["notes", "ghost", "notes"], right: ["mentor"] } } });
    const s = parseState(raw, catalog);
    expect(s.desktop.slots[0].left).toEqual(["notes"]);
    expect(s.desktop.slots[0].right).toEqual(["work", "mentor"]);
    expect(s.desktop.active).toBe(1);
    expect(parseState("{nope", catalog)).toEqual(defaultState(catalog));
    expect(loadPanels(catalog, { getItem: () => { throw new Error("blocked"); } })).toEqual(defaultState(catalog));
  });
  it("a refused write does not throw", () => {
    expect(() => savePanels(defaultState(catalog), { setItem: vi.fn(() => { throw new Error("full"); }) })).not.toThrow();
  });
});
