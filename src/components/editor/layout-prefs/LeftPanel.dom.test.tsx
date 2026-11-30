// @vitest-environment jsdom
// ED-PROTO-JEDNAKO (L-panel): layout c (chapter cards, the phone default) keeps the rail head: search, ≡ and ⧉.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { editorPanelLayoutsHr as t } from "@/lib/i18n/messages.hr";

vi.mock("../LocalDocument", () => ({ useLocalEditor: () => null }));
import { LeftPanel } from "./LeftPanel";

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
