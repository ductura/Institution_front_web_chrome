import { describe, expect, it, vi } from "vitest";

import { CHAPTER_MENU_EVENT, onChapterMenuRequest, requestChapterMenu } from "./chapter-menu-event";

// ED-PROTOTIP-USKLADI (lijevo): the "…" on a chapter row asks the chapter sheet to open its menu.
describe("chapter menu request", () => {
  it("reaches a listener, once per request, and stops after the listener is removed", () => {
    const target = new EventTarget();
    const handler = vi.fn();
    const stop = onChapterMenuRequest(handler, target);
    requestChapterMenu(target);
    requestChapterMenu(target);
    expect(handler).toHaveBeenCalledTimes(2);
    stop();
    requestChapterMenu(target);
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it("carries no data: the sheet reads the chapter from the cursor", () => {
    const target = new EventTarget();
    let seen: Event | null = null;
    onChapterMenuRequest(() => undefined, target);
    target.addEventListener(CHAPTER_MENU_EVENT, (e) => { seen = e; });
    requestChapterMenu(target);
    expect(seen).not.toBeNull();
    expect((seen as unknown as CustomEvent).detail ?? null).toBeNull();
  });
});
