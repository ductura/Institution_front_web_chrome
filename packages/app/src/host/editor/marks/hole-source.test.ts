// ED-104 (prototype text2.js holePop): a hole that asks for a source offers the work's sources, and choosing one
// turns it into a citation. Invented text and invented sources.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Schema } from "@tiptap/pm/model";

import { holeNeedsSource, holeSourceGroups, sourcesOf } from "./hole-source";
import { MarkActions } from "./MarksHost";
import { allPlaces, type Place } from "./marks-model";

const S1 = "11111111-1111-4111-8111-111111111111";
const S2 = "22222222-2222-4222-8222-222222222222";
const schema = new Schema({
  nodes: {
    doc: { content: "paragraph+", attrs: { sources: { default: [] } } },
    paragraph: { content: "inline*", group: "block" },
    text: { group: "inline" },
  },
});
const doc = schema.node("doc", { sources: [
  { id: S1, type: "book", title: "Izmišljena knjiga o vrtovima", authors: [{ family: "Izmišljenić", given: "Ana" }], issued: { year: 2020 } },
  { id: S2, type: "book", title: "Druga izmišljena knjiga", authors: [{ family: "Primjerić", given: "Ivo" }], issued: { year: 2018 } },
] }, [schema.node("paragraph", null, [schema.text("Tvrdnja [izvor] pa [?] i [citat Ivić].")])]);
const holes = allPlaces(doc, []).filter((p) => p.kind === "hole");

describe("a hole that asks for a source", () => {
  it("tells [izvor] and [citat …] from a mark to check", () => {
    expect(holes.map((h) => holeNeedsSource(doc, h))).toEqual([true, false, true]);
  });

  it("lists the work's sources", () => {
    expect(sourcesOf(doc).map((s) => s.id)).toEqual([S1, S2]);
  });

  const noop = () => {};
  const render = (place: Place, editable: boolean, sources?: { id: string; label: string }[]) =>
    renderToStaticMarkup(createElement(MarkActions, { place, more: true, editable, onNext: noop, onRemove: noop,
      onLink: noop, sources, onSource: noop, onAskSource: noop }));

  it("offers the sources, Dodaj novi izvor and the next place, but no removal", () => {
    const out = render(holes[0]!, true, [{ id: S1, label: "Izmišljenić, 2020" }]);
    expect(out).toContain("Ovdje nedostaje izvor");
    expect(out).toContain("Svi izvori (1)");
    expect(out).toContain("Izmišljenić, 2020");
    expect(out).toContain("Dodaj novi izvor…");
    expect(out).toContain("Sljedeće mjesto ›");
    expect(out).not.toContain("Provjereno, ukloni");
  });

  it("only explains on a text that cannot be written", () => {
    const out = render(holes[0]!, false, [{ id: S1, label: "Izmišljenić, 2020" }]);
    expect(out).not.toContain("Ovdje nedostaje izvor");
    expect(out).not.toContain("<button type=\"button\">Izmišljenić");
  });

  it("offers Zapravo treba izvor on a mark to check", () => {
    const out = render(holes[1]!, true);
    expect(out).toContain("Provjereno, ukloni");
    expect(out).toContain("Zapravo treba izvor");
  });
});

describe("ED-CIJELI (r.525): the group Zadnje korišteni and the note beside a mark", () => {
  const noop = () => {};
  const out = (recent: { id: string; label: string }[], rest: { id: string; label: string }[]) =>
    renderToStaticMarkup(createElement(MarkActions, { place: holes[0]!, more: false, editable: true, onNext: noop, onRemove: noop,
      onLink: noop, sources: rest, recent, onSource: noop }));

  it("lists the recent sources first and the others behind Svi izvori", () => {
    const html = out([{ id: S2, label: "Primjerić, 2018" }], [{ id: S1, label: "Izmišljenić, 2020" }]);
    expect(html).toContain("Zadnje korišteni");
    expect(html.indexOf("Primjerić, 2018")).toBeLessThan(html.indexOf("Svi izvori (1)"));
    expect(html).toContain("<details>");
  });

  it("keeps the plain list when nothing was used lately", () => {
    const html = out([], [{ id: S1, label: "Izmišljenić, 2020" }]);
    expect(html).not.toContain("Zadnje korišteni");
    expect(html).toContain("Svi izvori (1)");
    expect(html).not.toContain("<details>");
  });

  it("takes the sources used on this device first, then those cited before the hole, three at most", () => {
    const withCites = new Schema({ nodes: { doc: { content: "paragraph+", attrs: { sources: { default: [] } } }, paragraph: { content: "inline*", group: "block" }, text: { group: "inline" },
      citation: { inline: true, atom: true, group: "inline", attrs: { sourceId: { default: "" } } } } });
    const d = withCites.node("doc", { sources: doc.attrs.sources }, [withCites.node("paragraph", null, [
      withCites.node("citation", { sourceId: S1 }), withCites.text(" i [izvor]")])]);
    const hole = allPlaces(d, []).find((p) => p.kind === "hole")!;
    expect(holeSourceGroups(d, hole, []).recent.map((s) => s.id)).toEqual([S1]);
    expect(holeSourceGroups(d, hole, [S2]).recent.map((s) => s.id)).toEqual([S2, S1]);
    expect(holeSourceGroups(d, hole, [S2]).rest).toEqual([]);
    expect(holeSourceGroups(d, hole, ["gone"]).recent.map((s) => s.id)).toEqual([S1]);
  });

  it("draws the note fields of a mark to check and says so when they cannot be kept", () => {
    const kept = renderToStaticMarkup(createElement(MarkActions, { place: holes[1]!, more: false, editable: true, onNext: noop, onRemove: noop, onLink: noop,
      holeNote: { initial: { note: "provjeriti sate", link: "https://example.test/a" }, keepable: true, onSave: () => true } }));
    expect(kept).toContain("Što treba provjeriti");
    expect(kept).toContain("Gdje (poveznica ili naziv dokumenta)");
    expect(kept).toContain("provjeriti sate");
    expect(kept).toContain("Spremi bilješku");
    expect(kept).toContain("Otvori poveznicu");
    const lost = renderToStaticMarkup(createElement(MarkActions, { place: holes[1]!, more: false, editable: true, onNext: noop, onRemove: noop, onLink: noop,
      holeNote: { initial: { note: "", link: "" }, keepable: false, onSave: () => false } }));
    expect(lost).toContain("Bilješka uz mjesto još nije dostupna.");
    expect(lost).not.toContain("Spremi bilješku");
  });
});
