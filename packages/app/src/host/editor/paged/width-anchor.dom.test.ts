// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import { widthAnchor } from "./PagedSheet";

describe("widthAnchor", () => {
  function below(target: "note" | "text", focused = false, scrollTop = 300) {
    document.body.innerHTML = '<main><article><div id="text"><p>Tekst</p></div><div id="note">1</div></article></main>';
    const port = document.querySelector("main")!;
    const dom = document.getElementById("text")!;
    const note = document.getElementById("note")!;
    const place = { note: 400 };
    port.scrollTop = scrollTop;
    port.getBoundingClientRect = () => ({ top: 100, bottom: 700, left: 20, right: 620 }) as DOMRect;
    port.scrollBy = ((to: ScrollToOptions) => { if (to.behavior === "instant") port.scrollTop += to.top ?? 0; }) as typeof port.scrollBy;
    note.getBoundingClientRect = () => ({ top: place.note }) as DOMRect;
    dom.getBoundingClientRect = () => ({ top: -900, bottom: 90, left: 60, right: 560 }) as DOMRect;
    document.elementFromPoint = () => (target === "note" ? note : dom.firstElementChild);
    const view = { dom, composing: false, hasFocus: () => focused, state: {} };
    return { port, note, place, capture: () => widthAnchor(view as unknown as Parameters<typeof widthAnchor>[0], port) };
  }

  it("holds a note under the text while the pages above it grow", () => {
    const { port, place, capture } = below("note");
    const restore = capture();
    place.note += 1155;
    restore?.();
    expect(port.scrollTop).toBe(1455);
  });

  it("holds the closest note when the middle of the screen is the bare sheet", () => {
    const { port, note, place, capture } = below("note");
    document.elementFromPoint = (_x, y) => (y < 380 ? note : document.querySelector("article"));
    const restore = capture();
    place.note += 1155;
    restore?.();
    expect(port.scrollTop).toBe(1455);
  });

  it("leaves the text, the caret and the start of the work to the reading line", () => {
    expect(below("text").capture()).toBeUndefined();
    expect(below("note", true).capture()).toBeUndefined();
    expect(below("note", false, 0).capture()).toBeUndefined();
  });

  it("does nothing for a note that is no longer there", () => {
    const { port, note, place, capture } = below("note");
    const restore = capture();
    place.note += 1155;
    note.remove();
    restore?.();
    expect(port.scrollTop).toBe(300);
  });
});
