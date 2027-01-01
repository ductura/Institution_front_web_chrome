// @vitest-environment jsdom
// ED-SVI-ALATI: with no editor on the page (work not started or submitted) nobody answers the palette's request, so
// "⋯" shows the bar's own entries in the same window.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { moreEntries } from "./more-entries";
import { ToolbarWithBehaviour } from "./ToolbarBehaviour";
import { DEFAULT_PREFS } from "./toolbar-prefs";

import { preloadLazyParts } from "../../lazy-part";

// The windows below are loaded apart from the editor; here they are drawn at once.
beforeAll(preloadLazyParts);

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
  Element.prototype.scrollIntoView ??= () => undefined;
});
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

function bar(onBold: () => void) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const groups = [{ id: "text", label: "Tekst", actions: [{ id: "bold", label: "Podebljano", icon: "bold" as const, onSelect: onBold }] }];
  const prefs = { ...DEFAULT_PREFS, off: ["bold"] };
  act(() => root!.render(createElement(ToolbarWithBehaviour, { groups, prefs, onPrefs: () => undefined, label: "Alati", editable: false })));
  return host.querySelector<HTMLButtonElement>('button[aria-label="Svi alati i naredbe"]')!;
}
const options = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')];

describe("Svi alati without an editor", () => {
  it("lists the bar's entries and runs the chosen one", async () => {
    const onBold = vi.fn();
    const more = bar(onBold);
    act(() => more.click());
    const bold = options().find((o) => o.textContent?.includes("Podebljano"));
    expect(bold).toBeDefined();
    expect(options().some((o) => o.textContent?.includes("Prilagodi alate"))).toBe(true);
    await act(async () => { bold!.click(); await new Promise((done) => setTimeout(done, 5)); });
    expect(onBold).toHaveBeenCalledTimes(1);
    expect(options()).toHaveLength(0);
  });

  it("leaves the window to the editor when it answers", () => {
    const asked = vi.fn();
    const host = (event: Event) => { event.preventDefault(); asked((event as CustomEvent<string>).detail); };
    document.addEventListener("ductura:editor-dialog", host);
    const more = bar(() => undefined);
    act(() => more.click());
    expect(asked).toHaveBeenCalledWith("palette");
    expect(options()).toHaveLength(0);
    document.removeEventListener("ductura:editor-dialog", host);
  });

  // The sample's row has no counters. They come from the work after the bar has folded itself, so they are read when asked.
  it("lists a counter that joined the student's row after the bar had folded", () => {
    const host = document.createElement("div");
    host.dataset.studentTools = "";
    document.body.append(host);
    const mount = document.createElement("div");
    host.append(mount);
    root = createRoot(mount);
    act(() => root!.render(createElement(ToolbarWithBehaviour, { groups: [], prefs: DEFAULT_PREFS, onPrefs: () => undefined, label: "Alati", fit: true, foldAlways: true, editable: true })));
    expect(host.querySelector("[data-fold-always]")).not.toBeNull();
    expect(moreEntries().some((entry) => entry.label === "Otvoreni komentari: 2")).toBe(false);
    const counters = document.createElement("span");
    counters.dataset.counters = "";
    counters.innerHTML = '<button data-counter="cntCmt" aria-label="Otvoreni komentari: 2">2</button>';
    host.append(counters);
    const open = vi.fn();
    counters.querySelector("button")!.addEventListener("click", open);
    const entry = moreEntries().find((candidate) => candidate.label === "Otvoreni komentari: 2");
    entry!.run();
    expect(open).toHaveBeenCalledTimes(1);
  });
});
