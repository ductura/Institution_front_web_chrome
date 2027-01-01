// ED-132 (prototype text2.js t2Bib, t2Cont): a citation linked to a source says how the source will stand in
// the bibliography and offers "Pokaži u literaturi" and "Nastavi pisati". Invented text and invented sources.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Schema } from "@tiptap/pm/model";
import { EditorState, NodeSelection, TextSelection } from "@tiptap/pm/state";

import { citationAtCursor, citeInner, linkedCiteAt, removeCitation, setCitationPage, setCitationSource, setCitationVia } from "./cite-source";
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
  { id: S1, type: "book", title: "Ogledna knjiga o vrtovima", authors: [{ family: "Oglednić", given: "Ana" }], issued: { year: 2020 } },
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
    expect(pick?.entry).toContain("Ogledna knjiga o vrtovima");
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
    expect(out).toContain("Ogledna knjiga o vrtovima");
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

describe("Citirano prema of a linked citation (review thread)", () => {
  const viaSchema = new Schema({
    nodes: {
      doc: { content: "paragraph+", attrs: { sources: { default: [] } } },
      paragraph: { content: "inline*", group: "block" },
      text: { group: "inline" },
      citation: { inline: true, group: "inline", atom: true, attrs: { sourceId: { default: null }, locator: { default: null }, via: { default: null } } },
    },
  });
  const viaDoc = viaSchema.node("doc", { sources }, [viaSchema.node("paragraph", null, [viaSchema.text("Tvrdnja "), viaSchema.node("citation", { sourceId: S1 })])]);
  const noop = () => {};

  it("is offered where the schema keeps it, and not in an older one", () => {
    expect(linkedCiteAt(viaDoc, { pos: AT, inside: AT })).toMatchObject({ via: "", canVia: true });
    expect(linkedCiteAt(doc, { pos: AT, inside: AT })).toMatchObject({ via: "", canVia: false });
    expect(setCitationVia(EditorState.create({ doc }), AT, "Bell, 1973")).toBeNull();
  });

  it("sets, reads back and clears the secondary source; a text with control characters is refused", () => {
    const tr = setCitationVia(EditorState.create({ doc: viaDoc }), AT, "  Bell, 1973 ")!;
    expect(tr.doc.nodeAt(AT)?.attrs.via).toBe("Bell, 1973");
    expect(linkedCiteAt(tr.doc, { pos: AT, inside: AT })?.via).toBe("Bell, 1973");
    expect(setCitationVia(EditorState.create({ doc: tr.doc }), AT, "")!.doc.nodeAt(AT)?.attrs.via).toBeNull();
    expect(setCitationVia(EditorState.create({ doc: viaDoc }), AT, "Bell\u0007")).toBeNull();
    expect(setCitationVia(EditorState.create({ doc: viaDoc }), 2, "Bell, 1973")).toBeNull();
  });

  it("the popover has the field while the text can be written, and only says it in a work that cannot be written", () => {
    const pick = linkedCiteAt(viaDoc, { pos: AT, inside: AT })!;
    const html = (editable: boolean, via: string) => renderToStaticMarkup(createElement(MarkActions, {
      place: pick.place, more: false, editable, onNext: noop, onRemove: noop, onLink: noop,
      entry: pick.entry, onShowSource: noop, via: { initial: via, inner: "Oglednić, 2020", onSave: () => true },
    }));
    expect(html(true, "")).toContain("Citirano prema (ako izvornik niste čitali)");
    expect(html(true, "")).toContain("Spremi");
    expect(html(true, "")).toContain("U tekstu: (Bell, 1973, cit. prema Oglednić, 2020). U popis literature ide samo izvor koji ste čitali.");
    expect(html(true, "").indexOf("Otvori Literaturu")).toBeLessThan(html(true, "").indexOf("Citirano prema"));
    expect(html(false, "Bell, 1973")).toContain("Sekundarni navod: izvornik je Bell, 1973.");
    for (const editable of [true, false]) {
      expect(html(editable, "Bell, 1973")).toContain("potražite izvornik i provjerite navod u kontekstu");
    }
    expect(html(false, "")).not.toContain("potražite izvornik");
    expect(html(false, "Bell, 1973")).not.toContain("<input");
    expect(html(false, "")).not.toContain("Sekundarni navod");
  });
});

describe("citeInner", () => {
  it.each([
    ["(Alfa, 2020)", "", "Alfa, 2020"],
    ["(Alfa, 2020", "", "Alfa, 2020"],
    ["(Alfa, 2020; ", "", "Alfa, 2020"],
    ["Beta, 1973)", "", "Beta, 1973"],
    ["(Bell, 1973, cit. prema Alfa, 2020)", "Bell, 1973", "Alfa, 2020"],
  ])("reads %s as the citation's own label", (label, via, inner) => {
    expect(citeInner(label, via)).toBe(inner);
  });
  it("says izvor when no label is drawn", () => {
    expect(citeInner("", "")).toBe("izvor");
  });
});

describe("Stranica and Ukloni navod (prototype citePage, citeDel)", () => {
  it("sets, reads back and clears the page; control characters and a non-citation are refused", () => {
    const tr = setCitationPage(EditorState.create({ doc }), AT, " 14-16 ")!;
    expect(tr.doc.nodeAt(AT)?.attrs.locator).toBe("14-16");
    expect(linkedCiteAt(tr.doc, { pos: AT, inside: AT })?.locator).toBe("14-16");
    expect(setCitationPage(EditorState.create({ doc: tr.doc }), AT, "")!.doc.nodeAt(AT)?.attrs.locator).toBeNull();
    expect(setCitationPage(EditorState.create({ doc }), AT, "14\u0007")).toBeNull();
    expect(setCitationPage(EditorState.create({ doc }), 2, "14")).toBeNull();
  });

  it("takes only the citation out of the text", () => {
    const tr = removeCitation(EditorState.create({ doc }), AT)!;
    expect(tr.doc.textContent).toBe("Tvrdnja  i ");
    expect(tr.doc.nodeAt(AT)?.type.name).not.toBe("citation");
    expect(removeCitation(EditorState.create({ doc }), 2)).toBeNull();
  });
});

describe("ED-POB-96: another source for the same citation", () => {
  const S2 = "22222222-2222-4222-8222-222222222222";
  const two = schema.node("doc", { sources: [...sources, { ...sources[0]!, id: S2, title: "Druga ogledna knjiga" }] }, [schema.node("paragraph", null, [
    schema.text("Tvrdnja "), schema.node("citation", { sourceId: S1, locator: "14" }), schema.text("."),
  ])]);

  it("changes the source in its place and keeps the page; a source the work does not have is refused", () => {
    const state = EditorState.create({ doc: two });
    const next = setCitationSource(state, AT, S2)!.doc;
    expect(next.nodeAt(AT)?.attrs).toEqual({ sourceId: S2, locator: "14" });
    expect(next.textContent).toBe(two.textContent);
    expect(setCitationSource(state, AT, GONE)).toBeNull();
    expect(setCitationSource(state, 3, S2)).toBeNull();
  });

  it("offers the sources only while the text can be written", () => {
    const pick = linkedCiteAt(two, { pos: AT, inside: AT })!;
    const html = (editable: boolean) => renderToStaticMarkup(createElement(MarkActions, {
      place: pick.place, more: false, editable, onNext() {}, onRemove() {}, onLink() {}, entry: pick.entry, onShowSource() {},
      cite: { label: pick.label, title: pick.title, page: pick.locator, others: [{ id: S2, label: "Druga ogledna knjiga" }], onSource() {} },
    }));
    expect(html(true)).toContain("Promijeni izvor");
    expect(html(true)).toContain("Upisana stranica ostaje.");
    expect(html(false)).not.toContain("Promijeni izvor");
  });

  it("knows the citation beside the cursor or selected, and no other place", () => {
    const at = (selection: (s: EditorState) => TextSelection | NodeSelection) => {
      const state = EditorState.create({ doc: two });
      return citationAtCursor(state.apply(state.tr.setSelection(selection(state))));
    };
    expect(at((s) => TextSelection.create(s.doc, AT))).toBe(AT);
    expect(at((s) => TextSelection.create(s.doc, AT + 1))).toBe(AT);
    expect(at((s) => NodeSelection.create(s.doc, AT))).toBe(AT);
    expect(at((s) => TextSelection.create(s.doc, 3))).toBeNull();
    expect(at((s) => TextSelection.create(s.doc, 3, AT))).toBeNull();
  });
});
