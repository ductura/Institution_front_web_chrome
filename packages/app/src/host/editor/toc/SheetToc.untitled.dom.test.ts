// @vitest-environment jsdom
// A table without a title: the editor shows the number and the pale "Naslov tablice", a reader "bez naslova".
import { describe, expect, it } from "vitest";

import { showCaptions } from "./SheetToc";

const items = { tables: [{ pos: 0, n: 1, title: "" }], figures: [], listings: [], formulas: [], appendices: [] };

function draw(marked: boolean) {
  const block = document.createElement("div");
  block.setAttribute("data-atom", "table");
  block.innerHTML = `<table>${marked ? '<caption data-empty-caption="Naslov tablice"></caption>' : ""}</table>`;
  showCaptions({ nodeDOM: () => block }, items);
  return block.querySelector("caption")!;
}

describe("the caption of a table without a title", () => {
  it("is the number alone where the title is marked as missing", () => {
    expect(draw(true).textContent).toBe("Tablica 1.");
  });

  it("keeps \"bez naslova\" apart, so that a later mark can hide it", () => {
    const caption = draw(false);
    expect(caption.textContent).toBe("Tablica 1. bez naslova");
    expect(caption.querySelector("[data-untitled]")?.textContent).toBe(" bez naslova");
  });
});
