// @vitest-environment jsdom
// ED-POB-14: the tip of "Poništi" says what the next undo takes back; the button keeps its name.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TOOL_DESCRIPTIONS } from "../toolbar/tool-tip";
import { ToolbarWithBehaviour } from "../toolbar/ToolbarBehaviour";
import { DEFAULT_PREFS } from "../toolbar/toolbar-prefs";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.useRealTimers(); });

const groupsNow = () => [{ id: "history", label: "Povijest", actions: [
  { id: "undo", label: "Poništi", icon: "undo" as const, onSelect: () => undefined },
  { id: "redo", label: "Ponovi", icon: "redo" as const, onSelect: () => undefined },
] }];
const draw = (undoText?: string) => act(() => root!.render(createElement(ToolbarWithBehaviour, { groups: groupsNow(), prefs: DEFAULT_PREFS, onPrefs: () => undefined, label: "Alati", editable: true, undoText })));

describe("the tip of Poništi (ED-POB-14)", () => {
  it("says the step, follows it while open, and leaves the button's name alone", () => {
    vi.useFakeTimers();
    root = createRoot(document.body.appendChild(document.createElement("div")));
    draw("Poništava lijepljenje.");
    const button = document.querySelector<HTMLElement>('button[aria-label="Poništi"]')!;
    const described = () => document.getElementById(button.getAttribute("aria-describedby") ?? "")?.textContent;
    expect(described()).toBe("Poništava lijepljenje.");
    expect(document.querySelector('button[aria-label="Ponovi"]')!.hasAttribute("aria-describedby")).toBe(false);

    const over = new Event("pointerover", { bubbles: true });
    Object.defineProperty(over, "pointerType", { value: "mouse" });
    act(() => { button.dispatchEvent(over); vi.advanceTimersByTime(100); });
    // The toolbar is drawn again while the tip is on its way, as it is right after a change in the text.
    draw("Poništava lijepljenje.");
    act(() => { vi.advanceTimersByTime(1000); });
    const tip = () => document.querySelector('[role="tooltip"]')?.textContent;
    expect(tip()).toContain("Poništava lijepljenje.");
    draw("Poništava unos teksta.");
    expect(tip()).toContain("Poništava unos teksta.");
    draw();
    expect(tip()).toContain(TOOL_DESCRIPTIONS.undo);
    expect(button.hasAttribute("aria-describedby")).toBe(false);
    expect(button.getAttribute("aria-label")).toBe("Poništi");
  });
});
