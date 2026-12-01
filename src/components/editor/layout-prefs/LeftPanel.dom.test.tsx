// @vitest-environment jsdom
// ED-PROTO-JEDNAKO (L-panel): layout c (chapter cards, the phone default) keeps the rail head: search, ≡ and ⧉.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { editorPanelLayoutsHr as t } from "@/lib/i18n/messages.hr";

vi.mock("../LocalDocument", () => ({ useLocalEditor: () => null }));
import { barPercent, LeftPanel } from "./LeftPanel";
import { layoutPrefsHr } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

it.each(["a", "c"] as const)("layout %s draws the rail tools, ≡ and the contents copy", (layout) => {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<LeftPanel layout={layout} settings={null} onJump={() => undefined}
    sections={{ railTools: () => <input aria-label="Izmišljena pretraga" /> }} />));
  expect(host.querySelector('input[aria-label="Izmišljena pretraga"]')).not.toBeNull();
  expect(host.querySelector(`button[aria-label="${t.outlineOnly}"]`)).not.toBeNull();
  expect([...host.querySelectorAll("button")].some((b) => b.textContent?.includes(t.copyToc) || b.getAttribute("aria-label") === t.copyToc
    || b.title === t.copyToc)).toBe(true);
});

// ED-CIJELI: the row's progress bar fills against the goal when there is one, else against the longest chapter.
it("barPercent follows the goal, falls back to the longest chapter and stays within 0 to 100", () => {
  expect(barPercent(400, { min: 800, max: null }, 1000)).toBe(50);
  expect(barPercent(300, null, 600)).toBe(50);
  expect(barPercent(0, null, 0)).toBe(0);
  expect(barPercent(5000, { min: 800, max: null }, 1000)).toBeLessThanOrEqual(100);
});

it("names the row parts and the same-as-desktop choice in the prototype's words", () => {
  expect(layoutPrefsHr.same).toBe("Isti raspored");
  expect(layoutPrefsHr.rowParts.bar).toBe("Traka napretka");
  expect(layoutPrefsHr.barTitle(120, 800)).toBe("120 od 800 riječi");
});
