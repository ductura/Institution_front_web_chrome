// ED-132 (prototype text2.js t2Bib, t2Cont): a citation linked to a source says how the source will stand in
// the bibliography and offers "Pokaži u literaturi" and "Nastavi pisati". Invented text and invented sources.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";

import { citeInner, linkedCiteAt, setCitationVia } from "./cite-source";
import { MarkActions } from "./MarksHost";

const S1 = "11111111-1111-4111-8111-111111111111";
const GONE = "33333333-3333-4333-8333-333333333333";
const schema = new Schema({
  nodes: {
    doc: { content: "paragraph+", attrs: { sources: { default: [] } } },
    paragraph: { content: "inline*", group: "block" },
    text: { group: "inline" },
    citation: { inline: true, group: "inline", atom: true, attrs: { sourceId: { default: null }, locator: { default: null } } },
  },
});
const sources = [
  { id: S1, type: "book", title: "Izmišljena knjiga o vrtovima", authors: [{ family: "Izmišljenić", given: "Ana" }], issued: { year: 2020 } },
];
// "Tvrdnja " is 1..9, the citation of S1 is at 9, one of a source no longer in the list at 11.
const doc = schema.node("doc", { sources }, [schema.node("paragraph", null, [
  schema.text("Tvrdnja "), schema.node("citation", { sourceId: S1 }), schema.text(" i "), schema.node("citation", { sourceId: GONE }),
])]);
const AT = 9;
const OTHER = 12;

describe("a click on a linked citation", () => {
  it("finds the citation and its source's entry", () => {
    const pick = linkedCiteAt(doc, { pos: AT, inside: AT });
    expect(pick?.sourceId).toBe(S1);
    expect(pick?.entry).toContain("Izmišljena knjiga o vrtovima");
    expect(pick?.place).toMatchObject({ kind: "cite", level: 0, from: AT, to: AT + 1, name: "Navod je povezan s izvorom" });
  });

  it("finds it from the position just after it too", () => {
    expect(linkedCiteAt(doc, { pos: AT + 1, inside: -1 })?.sourceId).toBe(S1);
  });

  it("finds nothing in plain text or for a source that is gone", () => {
    expect(linkedCiteAt(doc, { pos: 3, inside: -1 })).toBeNull();
    expect(linkedCiteAt(doc, { pos: OTHER, inside: OTHER })).toBeNull();
  });
});

describe("popover of a linked citation", () => {
  const pick = linkedCiteAt(doc, { pos: AT, inside: AT })!;
  const noop = () => {};
  const html = (editable: boolean) => renderToStaticMarkup(createElement(MarkActions, {
    place: pick.place, more: false, editable, onNext: noop, onRemove: noop, onLink: noop,
    entry: pick.entry, onShowSource: noop,
    cite: { label: pick.label, title: pick.title, page: pick.locator, onSavePage: () => true, onRemove: noop },
  }));

  it("shows the source, the page field, Otvori Literaturu and Ukloni navod while the text can be written", () => {
    const out = html(true);
    expect(out).toContain("Izmišljena knjiga o vrtovima");
    expect(out).toContain("Stranica");
    expect(out).toContain("Spremi");
    expect(out).toContain("Otvori Literaturu");
    expect(out).toContain("Ukloni navod");
    expect(out).not.toContain("Nastavi pisati");
  });

  it("offers only the jump to Literatura in a work that cannot be written", () => {
    const out = html(false);
    expect(out).toContain("Otvori Literaturu");
    expect(out).not.toContain("Ukloni navod");
    expect(out).not.toContain("Stranica");
  });
});
