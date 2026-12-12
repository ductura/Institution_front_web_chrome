import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import Fold from "./Fold";

describe("Fold (WEB-PREDAJA-SAZETO)", () => {
  it("says the title and the state on one line and keeps the details in the page, closed", () => {
    const html = renderToStaticMarkup(h(Fold, { title: "Verzije", state: "3", children: h("p", null, "Popis verzija") }));
    expect(html).toMatch(/<details><summary class="[^"]+">/);
    expect(html).not.toContain(" open");
    expect(html).toContain("Verzije</span>");
    expect(html).toContain(">3</span>");
    expect(html).toContain("<p>Popis verzija</p>");
  });

  it("opens when asked, so what asks for action is never folded away", () => {
    const html = renderToStaticMarkup(h(Fold, { title: "Izjava", state: "Nije potvrđena.", open: true, children: h("button", null, "Potvrdi") }));
    expect(html).toContain("<details open=\"\">");
    expect(html).toContain("<button>Potvrdi</button>");
  });

  it("is a plain line without details when there is nothing to fold", () => {
    const html = renderToStaticMarkup(h(Fold, { title: "Razgovori", state: "Razgovora: 0." }));
    expect(html).not.toContain("<details");
    expect(html).toContain("Razgovora: 0.");
  });

  it("names a heading when asked and ties the state to an id", () => {
    const html = renderToStaticMarkup(h(Fold, { title: "Sesije", heading: true, state: "2", stateId: "sb-x", children: h("p", null, "x") }));
    expect(html).toMatch(/<h3 class="[^"]+">Sesije<\/h3>/);
    expect(html).toContain("id=\"sb-x\"");
  });
});
