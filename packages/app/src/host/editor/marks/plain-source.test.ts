// ED-CIJELI: the sources offered for a citation typed as text. Invented text and sources.
import { Schema } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";

import { linkHoleToSource } from "./hole-source";
import { allPlaces } from "./marks-model";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MarkActions } from "./MarksHost";
import { plainSources } from "./plain-source";

const S1 = "11111111-1111-4111-8111-111111111111";
const S2 = "22222222-2222-4222-8222-222222222222";
const schema = new Schema({ nodes: { doc: { content: "paragraph+", attrs: { sources: { default: [] } } }, paragraph: { content: "inline*", group: "block" }, text: { group: "inline" } } });
const doc = schema.node("doc", { sources: [
  { id: S1, type: "book", title: "Izmišljena knjiga", authors: [{ kind: "person", family: "Izmišljenić", given: "Ana" }], year: 2020 },
  { id: S2, type: "book", title: "Druga knjiga", authors: [{ kind: "person", family: "Primjerić", given: "Ivo" }], year: 2018 },
] }, [schema.node("paragraph", null, [schema.text("Tvrdnja (Izmišljenić, 2020) i (Nepoznati, 2001).")])]);
const plain = allPlaces(doc, []).filter((p) => p.kind === "plain");

describe("plainSources", () => {
  it("offers the source with the typed author and year first, the others after", () => {
    const hit = plainSources(doc, plain[0]!);
    expect(hit.text).toBe("(Izmišljenić, 2020)");
    expect(hit.match.map((s) => s.id)).toEqual([S1]);
    expect(hit.rest.map((s) => s.id)).toEqual([S2]);
  });
  it("finds no match for an author that is not in the list", () => {
    const none = plainSources(doc, plain[1]!);
    expect(none.match).toEqual([]);
    expect(none.rest).toHaveLength(2);
  });
  it("refuses to link without an editor", () => {
    expect(linkHoleToSource(null, plain[0]!, S1)).toBe(false);
  });

  it("draws the popover as the prototype does: title, the typed text, the matching source, the rest behind a summary", () => {
    const out = renderToStaticMarkup(createElement(MarkActions, { place: plain[0]!, more: false, editable: true, onNext: () => {}, onRemove: () => {},
      onLink: () => {}, onSource: () => {}, plainOffer: plainSources(doc, plain[0]!) }));
    expect(out).toContain("Navod nije povezan s izvorom");
    expect(out).toContain("(Izmišljenić, 2020) je upisan kao običan tekst");
    expect(out).toContain("Izvor iz Vašeg popisa koji odgovara");
    expect(out).toContain("Drugi izvor iz popisa (1)");
    expect(out).toContain("Dodaj novi izvor");
  });
});

describe("ED-CIJELI (r.524): the typed author and year for the new source", () => {
  it("reads them from the citation typed as text", () => {
    const hit = plainSources(doc, plain[0]!);
    expect(hit.author).toBe("Izmišljenić");
    expect(hit.year).toBe(2020);
  });
  it("shows them beside Dodaj novi izvor… and sends them with the request", () => {
    const out = renderToStaticMarkup(createElement(MarkActions, { place: plain[0]!, more: false, editable: true, onNext: () => {}, onRemove: () => {},
      onLink: () => {}, onSource: () => {}, onNewSource: () => {}, plainOffer: plainSources(doc, plain[0]!) }));
    expect(out).toContain("Dodaj novi izvor…");
    expect(out).toContain("Izmišljenić, 2020");
  });
});
