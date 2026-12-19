// @vitest-environment jsdom
// ED-OGL-15: the tool row's one focus button, Maximize "Fokus" outside focus mode and Minimize "Izađi iz fokusa"
// in it (sample workspace.js:99); a click asks the layout to switch, whichever state it is in.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { FOCUS_MODE_EVENT, FocusModeState, requestedFocus } from "@/components/editor/layout-prefs/focus-mode";
import { FocusToolButton } from "./FocusToolButton";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

function draw(on: boolean): HTMLButtonElement {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(createElement(FocusModeState.Provider, { value: on }, createElement(FocusToolButton))));
  return host.querySelector<HTMLButtonElement>('button[data-tool="focus"]')!;
}

describe("FocusToolButton (ED-OGL-15)", () => {
  it("outside focus mode it offers focus with Ctrl+.", () => {
    const button = draw(false);
    expect(button.getAttribute("aria-label")).toBe("Fokus");
    expect(button.title).toBe("Pisanje bez ometanja (Ctrl+.)");
    expect(button.hasAttribute("data-focus-on")).toBe(false);
    expect(button.getAttribute("aria-keyshortcuts")).toBe("Control+Period Meta+Period");
  });

  it("in focus mode the same button leaves it, and names Esc", () => {
    const button = draw(true);
    expect(button.getAttribute("aria-label")).toBe("Izađi iz fokusa");
    expect(button.title).toBe("Izađi iz fokusa (Esc)");
    expect(button.hasAttribute("data-focus-on")).toBe(true);
    expect(button.getAttribute("aria-keyshortcuts")).toContain("Escape");
  });

  it("a click sends a switch request, which leaves focus mode when it is on", () => {
    const button = draw(true);
    const heard: Event[] = [];
    const listen = (event: Event) => heard.push(event);
    document.addEventListener(FOCUS_MODE_EVENT, listen);
    act(() => button.click());
    document.removeEventListener(FOCUS_MODE_EVENT, listen);
    expect(heard).toHaveLength(1);
    const [event] = heard;
    if (!event) throw new Error("expected one focus mode event");
    expect(requestedFocus(event, true)).toBe(false);
  });
});
