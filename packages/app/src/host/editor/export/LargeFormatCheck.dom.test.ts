// @vitest-environment jsdom
// TEH-117: the check as a student drives it. The drawing is invented.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import LargeFormatCheck from "./LargeFormatCheck";
import { largeFormatText as t } from "./large-format.messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const read = vi.fn();
vi.mock("../../../../../../src/components/editor/sources/proofs/pdf-facts", () => ({ readPdfFacts: (bytes: ArrayBuffer) => read(bytes) }));
let root: Root | undefined;
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

const pt = (mm: number) => (mm * 72) / 25.4;
async function pick() {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h(LargeFormatCheck)));
  const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, "files", { value: [new File(["x"], "nacrt.pdf")], configurable: true });
  await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
  await vi.waitFor(() => expect(host.textContent).not.toContain(t.reading));
  return host;
}

it("lists the failed checks with their pages", async () => {
  const page = { width: pt(420), height: pt(297), thinnest: 0, lightest: "#000000", box: null, missingFonts: 0 };
  read.mockResolvedValue({ total: 1, pages: [page] });
  const host = await pick();
  await vi.waitFor(() => expect(host.querySelector('[data-check="lines"] td')?.textContent).toBe("1"));
  expect(host.querySelector('[data-check="margins"] td')?.textContent).toBe(t.ok);
  expect(host.textContent).toContain(t.fit("A3", 71));
});

it("says so when the file cannot be read", async () => {
  read.mockRejectedValue(new Error("bad"));
  const host = await pick();
  await vi.waitFor(() => expect(host.textContent).toContain(t.failed));
});
