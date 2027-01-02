// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { ShortcutPlatform } from "../../shared/platform/shortcut-platform";
import { ToolbarWithBehaviour } from "./ToolbarBehaviour";
import { DEFAULT_PREFS } from "./toolbar-prefs";

import { preloadLazyParts } from "../../lazy-part";

// The windows below are loaded apart from the editor; here they are drawn at once.
beforeAll(preloadLazyParts);

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("visible toolbar shortcuts", () => {
  it.each([
    ["windows", "Control", "Ctrl+B", "Ctrl+Y"],
    ["macos", "Meta", "⌘+B", "⌘+Shift+Z"],
    ["apple-mobile", "Meta", "Ctrl/⌘+B", "Ctrl+Y ili ⌘+Shift+Z"],
    ["unknown", "Control", "Ctrl/⌘+B", "Ctrl+Y ili ⌘+Shift+Z"],
  ] satisfies [ShortcutPlatform, string, string, string][])("uses the same conventions in the tooltip and the ⋯ list on %s", (shortcutPlatform, modifier, boldHint, redoHint) => {
    vi.useFakeTimers();
    // jsdom has no modal dialogs; "Svi alati" opens one.
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const redo = vi.fn();
    act(() => root!.render(createElement(ToolbarWithBehaviour, {
      groups: [{ id: "text", label: "Tekst", actions: [
        { id: "bold", label: "Podebljano", icon: "bold", shortcut: `${modifier}+B`, onSelect: () => undefined },
        { id: "redo", label: "Ponovi izmjenu", icon: "redo", shortcut: modifier === "Meta" ? "Meta+Shift+Z" : "Control+Y", onSelect: redo },
      ] }],
      prefs: { ...DEFAULT_PREFS, off: ["redo"] },
      onPrefs: () => undefined, label: "Alati", editable: true, shortcutPlatform,
    })));

    const bold = host.querySelector<HTMLButtonElement>('[aria-label="Podebljano"]')!;
    expect(bold.getAttribute("aria-keyshortcuts")).toBe(`${modifier}+B`);
    act(() => bold.focus());
    act(() => vi.advanceTimersByTime(1));
    expect(document.querySelector('[role="tooltip"]')?.textContent).toContain(boldHint);

    const more = host.querySelector<HTMLButtonElement>('button[aria-label="Svi alati i naredbe"]')!;
    act(() => more.click());
    const item = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((entry) => entry.textContent?.includes("Ponovi izmjenu"));
    expect(item?.textContent).toContain(redoHint);
    act(() => item?.click());
    act(() => vi.runOnlyPendingTimers());
    expect(redo).toHaveBeenCalledOnce();
  });
});
