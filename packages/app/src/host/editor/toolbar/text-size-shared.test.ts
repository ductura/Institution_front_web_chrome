import { describe, expect, it } from "vitest";

import { saveZoom, subscribeZoom, zoomNow } from "./text-size";

// STUD-3: the toolbar and the status bar read one text size; a save by either is seen by both at once.
describe("the shared text size", () => {
  it("tells every listener when the size is saved and holds it for this visit", () => {
    const seen: number[] = [];
    const off = subscribeZoom(() => seen.push(zoomNow()));
    saveZoom(1.3, null);
    saveZoom(1, null);
    off();
    saveZoom(1.5, null);
    expect(seen).toEqual([1.3, 1]);
    expect(zoomNow()).toBe(1.5);
    saveZoom(1, null);
  });
});
