// @vitest-environment jsdom
// ED-CIJELI: Alt+F10 moves focus to the toolbar's roving stop, before the page's own handler sees the key.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { ToolbarWithBehaviour } from "./ToolbarBehaviour";
import { DEFAULT_PREFS } from "./toolbar-prefs";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

const groups = [{ id: "text", label: "Tekst", actions: [
  { id: "bold", label: "Podebljano", icon: "bold" as const, onSelect: () => undefined },
  { id: "italic", label: "Kurziv", icon: "italic" as const, onSelect: () => undefined },
] }];

describe("Alt+F10 (ED-CIJELI)", () => {
  it("focuses the toolbar's tab stop and takes the key", () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(createElement(ToolbarWithBehaviour, { groups, prefs: DEFAULT_PREFS, onPrefs: () => undefined, label: "Alati", editable: true })));
    const event = new KeyboardEvent("keydown", { key: "F10", altKey: true, bubbles: true, cancelable: true });
    act(() => { document.body.dispatchEvent(event); });
    const stop = host.querySelector<HTMLElement>('[role="toolbar"] [tabindex="0"]');
    expect(stop).not.toBeNull();
    expect(document.activeElement).toBe(stop);
    expect(event.defaultPrevented).toBe(true);
  });

  it("sends Esc from the bar back to the text", () => {
    const text = document.createElement("div");
    text.className = "ProseMirror";
    text.tabIndex = 0;
    document.body.append(text);
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(createElement(ToolbarWithBehaviour, { groups, prefs: DEFAULT_PREFS, onPrefs: () => undefined, label: "Alati", editable: true })));
    const stop = host.querySelector<HTMLElement>('[role="toolbar"] [tabindex="0"]')!;
    stop.focus();
    const esc = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    act(() => { stop.dispatchEvent(esc); });
    expect(document.activeElement).toBe(text);
    expect(esc.defaultPrevented).toBe(true);
  });
});
