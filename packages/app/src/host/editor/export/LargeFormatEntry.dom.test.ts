// @vitest-environment jsdom
// TEH-117: the check is fetched on opening, and a failed fetch does not leave the print preview.
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import LargeFormatEntry from "./LargeFormatEntry";
import { largeFormatText as t } from "./large-format.messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("loads only when opened, says when that fails and tries again", async () => {
  const load = vi.fn()
    .mockRejectedValueOnce(new Error("chunk"))
    .mockResolvedValue({ default: () => h("p", null, "provjera") });
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  act(() => root.render(h(LargeFormatEntry, { load })));
  expect(load).not.toHaveBeenCalled();
  const details = host.querySelector("details")!;
  // jsdom fires `toggle` by itself, a task later.
  await act(async () => { details.open = true; await new Promise((resolve) => setTimeout(resolve, 20)); });
  expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.notLoaded);
  await act(async () => { host.querySelector("button")!.click(); });
  expect(host.textContent).toContain("provjera");
  expect(load).toHaveBeenCalledTimes(2);
  act(() => root.unmount());
});
