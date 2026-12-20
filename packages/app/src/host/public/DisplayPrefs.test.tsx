// @vitest-environment jsdom
// DIZ-KONTRAST-MORE: the public screens follow the display settings kept in the browser, as the side shell does.
import { DISPLAY_KEY, saveDisplay, DEFAULT_DISPLAY } from "@ductura/ui";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { DisplayPrefs } from "./DisplayPrefs";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const html = document.documentElement;
let root: Root | undefined;
let host: HTMLElement | undefined;

function mount() {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(createElement(DisplayPrefs)));
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = undefined;
  localStorage.clear();
  for (const name of ["data-display-motion", "data-display-contrast", "data-display-spacing"]) html.removeAttribute(name);
});

describe("DisplayPrefs", () => {
  it("puts the kept higher contrast and less motion on <html> and draws nothing", () => {
    localStorage.setItem(DISPLAY_KEY, JSON.stringify({ ...DEFAULT_DISPLAY, contrast: "more", motion: "reduce" }));
    mount();
    expect(html.getAttribute("data-display-contrast")).toBe("more");
    expect(html.getAttribute("data-display-motion")).toBe("reduce");
    expect(host!.childNodes).toHaveLength(0);
  });

  it("leaves <html> without the attributes when nothing is kept", () => {
    html.setAttribute("data-display-contrast", "more");
    mount();
    expect(html.hasAttribute("data-display-contrast")).toBe(false);
  });

  it("follows a change made later, here or in another tab", () => {
    mount();
    expect(html.hasAttribute("data-display-contrast")).toBe(false);
    act(() => saveDisplay({ ...DEFAULT_DISPLAY, contrast: "more" }, () => localStorage));
    expect(html.getAttribute("data-display-contrast")).toBe("more");
  });
});
