// @vitest-environment jsdom
// ED-132 (prototype text2.js t2Bib): "Pokaži u literaturi" opens Literatura and brings the source's row
// into view, marked for a moment, also when the list is drawn a few frames later. Invented entries.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OPEN_PANEL_EVENT } from "../../../../../../src/components/editor/layout-prefs/open-panel.ts";
import { ENTRY_ATTR, entryRow, showInLiterature } from "./cite-source";

const ENTRY = "Izmišljenić (2020). Izmišljena knjiga o vrtovima";

const row = (entry: string): HTMLLIElement => {
  const li = document.createElement("li");
  li.setAttribute(ENTRY_ATTR, entry);
  li.scrollIntoView = vi.fn();
  document.body.append(li);
  return li;
};

describe("Pokaži u literaturi", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => setTimeout(() => cb(0), 16) as unknown as number);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it("finds the row by its entry, not a similar one", () => {
    row("Izmišljenić (2020). Druga knjiga");
    const mine = row(ENTRY);
    expect(entryRow(ENTRY)).toBe(mine);
    expect(entryRow("Nepostojeći (1999). Ništa")).toBeNull();
  });

  it("opens Literatura and marks the row once it is drawn", () => {
    const asked: unknown[] = [];
    document.addEventListener(OPEN_PANEL_EVENT, (e) => asked.push((e as CustomEvent).detail), { once: true });
    showInLiterature(ENTRY);
    expect(asked).toEqual(["sources"]);
    vi.advanceTimersByTime(48);
    const li = row(ENTRY);
    vi.advanceTimersByTime(16);
    expect(li.scrollIntoView).toHaveBeenCalledWith({ block: "center" });
    expect(li.hasAttribute("data-flash")).toBe(true);
    vi.advanceTimersByTime(1600);
    expect(li.hasAttribute("data-flash")).toBe(false);
  });

  it("gives up quietly when the row never appears", () => {
    showInLiterature(ENTRY);
    expect(() => vi.advanceTimersByTime(16 * 40)).not.toThrow();
  });
});
