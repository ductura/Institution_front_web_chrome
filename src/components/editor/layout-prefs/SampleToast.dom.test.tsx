// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";

import { ToastRegion } from "@ductura/ui";
import manuscript from "./StudentManuscript.module.css";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("wraps the shared toast region in the editor's sample toast without changing its markup", () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    act(() => root.render(
      <div className={manuscript.sampleToast}>
        <ToastRegion toasts={[{ id: 1, text: "Spremljeno", tone: "neutral" }]} onDismiss={() => {}} label="Obavijesti" closeLabel="Zatvori" />
      </div>,
    ));
    expect(manuscript.sampleToast).toBeTruthy();
    // The scoped CSS reaches the toast as wrapper > section > status list > toast.
    const toast = host.querySelector(":scope > div > section > div[role=status] > div");
    expect(toast?.textContent).toContain("Spremljeno");
    expect(host.querySelector("section")?.getAttribute("aria-label")).toBe("Obavijesti");
    expect(host.querySelector("button")?.getAttribute("aria-label")).toBe("Zatvori");
  } finally {
    act(() => root.unmount());
  }
});

it("draws the sample toast: 60 px above the foot, 12 px corners, Info glyph, mobile offset", () => {
  const css = readFileSync(join(__dirname, "StudentManuscript.module.css"), "utf8");
  const rule = (sel: string) => css.slice(css.indexOf(sel), css.indexOf("}", css.indexOf(sel)));
  expect(rule(".sampleToast > section {")).toContain("bottom: 60px");
  // The wrapper keeps no box, so in the framed shell's stage cell it never lies over the sheet.
  expect(rule(".sampleToast {")).toContain("display: contents");
  const box = rule(".sampleToast > section > div > div {");
  expect(box).toContain("border-radius: 12px");
  expect(box).toContain("padding: 12px 16px");
  expect(box).toContain("font-size: var(--fs-ui)");
  expect(css).toContain(".sampleToast > section > div > div::before");
  expect(css).toContain("bottom: calc(68px + env(safe-area-inset-bottom))");
  expect(css).not.toContain("\u00b7");
});
