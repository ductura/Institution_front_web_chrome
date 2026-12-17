// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { browserStorage, DEFAULT_DISPLAY, DISPLAY_KEY, readDisplay, saveDisplay } from "@ductura/ui";
import { DisplaySettings } from "./DisplaySettings";

vi.mock("./Appearance", () => ({ AppearanceButton: () => null, ProfileAppearance: () => null }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("keeps live panel and other-tab settings when choosing another profile option", () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const original = readDisplay(browserStorage);
  const button = (name: string) => [...host.querySelectorAll("button")].find(b => b.textContent === name)!;
  try {
    localStorage.removeItem(DISPLAY_KEY);
    act(() => root.render(h(DisplaySettings)));
    act(() => saveDisplay({ ...DEFAULT_DISPLAY, motion: "reduce" }, browserStorage));
    expect(button("Smanjeno").getAttribute("aria-pressed")).toBe("true");
    const updated = { ...DEFAULT_DISPLAY, motion: "reduce", textSize: "130" };
    act(() => window.dispatchEvent(new StorageEvent("storage", { key: DISPLAY_KEY, newValue: JSON.stringify(updated) })));
    expect(button("130 %").getAttribute("aria-pressed")).toBe("true");
    act(() => button("Jači").click());
    expect(readDisplay(browserStorage)).toEqual({ ...updated, contrast: "more" });
  } finally {
    act(() => root.unmount());
    saveDisplay(original, browserStorage);
  }
});
