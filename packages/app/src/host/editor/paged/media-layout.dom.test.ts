// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { watchMedia } from "./PagedSheet";

it("reflows after image and table resizing without tracking the gaps or removed blocks", async () => {
  const root = document.createElement("div");
  root.innerHTML = '<p>Uvod</p><figure data-image></figure><div class="ductura-page-gap"></div>';
  const tracked = new Set<Element>();
  let resized = () => {};
  vi.stubGlobal("ResizeObserver", class {
    constructor(fn: () => void) { resized = fn; }
    observe(block: Element) { tracked.add(block); }
    unobserve(block: Element) { tracked.delete(block); }
    disconnect() { tracked.clear(); }
  });
  const changed = vi.fn();
  const stop = watchMedia(root, changed);
  try {
    expect([...tracked]).toEqual([root.querySelector("figure")]);
    root.querySelector("figure")!.remove();
    root.insertAdjacentHTML("beforeend", '<div data-atom="table"><table></table></div><p>Zaključak</p>');
    await Promise.resolve();
    expect([...tracked]).toEqual([root.querySelector("[data-atom]")]);
    resized();
    expect(changed).toHaveBeenCalledOnce();
  } finally { stop(); vi.unstubAllGlobals(); }
  root.insertAdjacentHTML("beforeend", "<figure data-image></figure>");
  await Promise.resolve();
  expect(tracked.size).toBe(0);
});
