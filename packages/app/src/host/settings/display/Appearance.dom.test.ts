// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { DEFAULT_DISPLAY, DISPLAY_KEY } from "@ductura/ui";
import { AppearanceButton, AppearanceProvider } from "./Appearance";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("closes one layer at a time and restores the account toggle if its menu collapsed", () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const escape = (cancel = false) => {
    const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    if (cancel) event.preventDefault();
    act(() => { document.activeElement?.dispatchEvent(event); });
    return event;
  };
  try {
    act(() => root.render(h(AppearanceProvider, { children: h("div", {},
      h("button", { "aria-controls": "account" }, "Račun"),
      h("div", { id: "account" }, h(AppearanceButton, {}))) })));
    const opener = host.querySelector<HTMLButtonElement>("#account button")!;
    opener.focus();
    act(() => opener.click());
    expect(document.activeElement).toBe(host.querySelector(".close"));
    escape(true);
    expect(host.querySelector("aside")).not.toBeNull();
    expect(escape().defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(opener);
    act(() => opener.click());
    host.querySelector("#account")!.setAttribute("inert", "");
    act(() => host.querySelector<HTMLButtonElement>(".close")!.click());
    expect(document.activeElement).toBe(host.querySelector("[aria-controls=account]"));
  } finally {
    act(() => root.unmount());
    host.remove();
    localStorage.clear();
  }
});

it("puts the kept display settings on <html> for every page, and follows another tab (no side shell needed)", () => {
  const html = document.documentElement;
  const host = document.createElement("div");
  const root = createRoot(host);
  localStorage.setItem(DISPLAY_KEY, JSON.stringify({ ...DEFAULT_DISPLAY, motion: "reduce", contrast: "more" }));
  try {
    act(() => root.render(h(AppearanceProvider, { children: null })));
    expect(html.getAttribute("data-display-motion")).toBe("reduce");
    expect(html.getAttribute("data-display-contrast")).toBe("more");
    act(() => window.dispatchEvent(new StorageEvent("storage", { key: DISPLAY_KEY, newValue: JSON.stringify({ ...DEFAULT_DISPLAY, spacing: "wide" }) })));
    expect(html.hasAttribute("data-display-motion")).toBe(false);
    expect(html.hasAttribute("data-display-contrast")).toBe(false);
    expect(html.getAttribute("data-display-spacing")).toBe("wide");
  } finally {
    act(() => root.unmount());
    localStorage.clear();
    html.removeAttribute("data-display-spacing");
  }
});
