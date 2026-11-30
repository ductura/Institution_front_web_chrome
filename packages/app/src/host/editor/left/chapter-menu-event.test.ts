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

  it("carries only the button the menu is anchored to", () => {
    const target = new EventTarget();
    const anchors: (HTMLElement | null)[] = [];
    onChapterMenuRequest((anchor) => anchors.push(anchor), target);
    let seen: Event | null = null;
    target.addEventListener(CHAPTER_MENU_EVENT, (e) => { seen = e; });
    requestChapterMenu(target);
    expect(seen).not.toBeNull();
    expect((seen as unknown as CustomEvent).detail ?? null).toBeNull();
    const button = { tagName: "BUTTON" } as unknown as HTMLElement;
    requestChapterMenu(target, button);
    expect(anchors).toEqual([null, button]);
  });
});
