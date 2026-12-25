// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { FormulaDrawing } from "./FormulaDrawing";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("draws a formula without style attributes, which the page policy refuses", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => root.render(<FormulaDrawing tex={String.raw`\frac{a}{b}+\fcolorbox{red}{white}{z}`} />));
  await vi.waitFor(() => expect(host.querySelector("mfrac")).not.toBeNull());
  expect(host.querySelector("math")!.textContent).toContain("z");
  expect(host.innerHTML).not.toMatch(/\sstyle=/);
  act(() => root.unmount());
});
