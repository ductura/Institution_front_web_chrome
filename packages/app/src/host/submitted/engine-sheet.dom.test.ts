// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import literature from "../editor/bibliography/student/SheetLiterature.module.css";
import { engineSheet, LITERATURE } from "./engine-sheet";
import { fillFrom } from "./EngineText";

describe("the text of our engine on the copied paper", () => {
  it("keeps tables, pictures and the literature, and a place for each cell", () => {
    const source = document.createElement("div");
    source.innerHTML = `<div data-submitted-work=""><div data-submitted-editor=""><div class="ProseMirror" contenteditable="false"><p data-node-id="a">Jedan <em>dva</em></p>
<table><tbody><tr><td><p data-node-id="c1">x</p></td><td><p data-node-id="c2">y</p></td></tr></tbody></table><figure><img alt="Slika"></figure></div></div><section id="lit"><p>Izvor</p></section></div>`;
    const sheet = engineSheet(source)!;
    expect(sheet.order).toEqual(["a", "c1", "c2", "dio-2", "uz-rad-0"]);
    const drawn = sheet.order.map((id) => { const p = document.createElement("p"); sheet.fill(p, id); return p; });
    // A table cannot stand inside a paragraph: its block is drawn in a division.
    expect(sheet.order.map((id) => sheet.tag(id)).slice(0, 2)).toEqual(["p", "div"]);
    expect(drawn[0]!.innerHTML).toBe("Jedan <em>dva</em>");
    expect(drawn[1]!.querySelectorAll("td")).toHaveLength(2);
    expect(drawn[2]!.hidden).toBe(true);
    expect(drawn[3]!.querySelector("img")!.alt).toBe("Slika");
    expect(drawn[4]!.textContent).toBe("Izvor");
    expect(drawn[4]!.querySelector("[id]")).toBeNull();
  });

  it("keeps a paragraph's named style on the copied paragraph, in both readers", () => {
    const source = document.createElement("div");
    source.innerHTML = `<div data-submitted-editor=""><div class="ProseMirror"><p data-node-id="a" data-align="left" data-styled-bold="" data-styled-align="center" data-indent="2" data-indent-styled="" style="--styled-letter-spacing:1pt">Naslovnica</p></div></div>`;
    const printed = document.createElement("p"), read = document.createElement("p");
    engineSheet(source)!.fill(printed, "a");
    fillFrom(source, read, "a", undefined, "Naslovnica");
    for (const p of [printed, read]) {
      expect([...p.attributes].map((a) => a.name).sort()).toEqual(["data-indent", "data-indent-styled", "data-styled-align", "data-styled-bold", "style"]);
      expect(p.style.getPropertyValue("--styled-letter-spacing")).toBe("1pt");
      expect(p.textContent).toBe("Naslovnica");
    }
  });

  it("takes the derived list of literature without its heading, and leaves it out when nothing is cited", () => {
    const list = (entry: string) => {
      const source = document.createElement("div");
      source.innerHTML = `<div data-submitted-editor=""><div class="ProseMirror"><p data-node-id="a">Tekst</p></div></div>
<section data-sheet-bibliography=""><h2>Literatura</h2>${entry}<p class="${literature.note}">Popis se slaže sam.</p></section>`;
      return engineSheet(source)!;
    };
    const sheet = list("<p>Horvat, A. (2020). Vrtovi.</p>");
    expect(sheet.order).toEqual(["a", LITERATURE]);
    const p = document.createElement("p");
    sheet.fill(p, LITERATURE);
    expect(p.textContent).toContain("Horvat, A. (2020). Vrtovi.");
    expect(p.querySelector("h2")).toBeNull();
    expect(list("").order).toEqual(["a"]);
  });

  it("writes a citation's label as text that is not the author's own, and leaves the source as it was", () => {
    const source = document.createElement("div");
    source.innerHTML = `<div data-submitted-editor=""><div class="ProseMirror"><p data-node-id="a">Tekst <span class="cite" data-cite-label="[1]" contenteditable="false"></span>.<span class="cite-fn" data-cite-label="2"></span></p>
<table><tbody><tr><td><p data-node-id="c1">Polje <span class="cite" data-cite-label="[2]"></span></p></td></tr></tbody></table></div></div>`;
    const sheet = engineSheet(source)!;
    const [passage, table] = sheet.order.map((id) => { const p = document.createElement("p"); sheet.fill(p, id); return p; });
    expect(passage!.textContent).toBe("Tekst [1].2");
    expect(passage!.querySelector("sup")!.textContent).toBe("2");
    expect([...passage!.querySelectorAll("[data-atom]")].map((part) => part.textContent)).toEqual(["[1]", "2"]);
    expect(passage!.querySelector("[data-cite-label]")).toBeNull();
    expect(table!.textContent).toContain("Polje [2]");
    expect(source.querySelectorAll("[data-cite-label]")).toHaveLength(3);
  });
});
