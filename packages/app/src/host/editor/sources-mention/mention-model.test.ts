import { SOURCE_TYPES, SOURCE_TYPES_V5 } from "@/domain/document/schema";
import { getSchema } from "@tiptap/core";
import type { SourceDraft } from "@ductura/ui";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { createEditorExtensionsV2, NO_OBSERVATION, sourceOfChange, tiptapToCanonicalV2 } from "@/editor";
import { originOfChange } from "@/components/editor/origin/origin-tracker";
import { triggerItems } from "@/components/editor/triggers/items";
import {
  addSourceAt, addSourceTransaction, citationCount, citedSourcesIn, editSourceTransaction, linkPlaceTransaction, listedSources, mentionSources,
  nextPlace, placeExcerpt, plainCitationPlaces, unsourcedCitationPlaces, removeSourceTransaction, sourceDraftOf,
} from "./mention-model";

const ID = "00000000-0000-4000-8000-00000000c0a1";
const NEW = "00000000-0000-4000-8000-00000000c0a2";
const book = { id: ID, type: "book", title: "Sintetični vrt", year: 2026, place: "Sintetični grad", publisher: "Sintetični nakladnik",
  authors: [{ kind: "organization", name: "Sintetični institut" }] };
const draft: SourceDraft = { type: "article", title: "Kišni vrtovi", year: 2025, journal: "Sintetični časopis",
  authors: [{ kind: "person", family: "Sintetični", given: "Ana" }] };

function stateWith(text: string, sources: unknown[] = [book], select = 1) {
  const schema = getSchema(createEditorExtensionsV2());
  const doc = schema.nodeFromJSON({ type: "doc", attrs: { sources }, content: [{
    type: "paragraph", attrs: { nodeId: "00000000-0000-4000-8000-000000000001" }, content: [{ type: "text", text }] }] });
  return EditorState.create({ doc, selection: TextSelection.create(doc, select) });
}
const view = (state: EditorState) => { const v = { state, dispatch: (tr: Parameters<EditorState["apply"]>[0]) => { v.state = v.state.apply(tr); } }; return v; };

it("lists the sources of the work as menu rows, with notes that have a page", () => {
  const rows = mentionSources([book, { id: "x" }, null], [
    { sourceId: ID, id: "n1", page: " 14 ", text: "Usporediti vrste tla." },
    { sourceId: ID, id: "n2", page: null, text: "bez stranice" },
    { sourceId: "other", id: "n3", page: "3", text: "tuđa" },
  ]);
  expect(rows).toEqual([{ id: ID, label: "Sintetični institut (2026)", title: "Sintetični vrt", search: "Sintetični vrt",
    notes: [{ id: "n1", page: "14", text: "Usporediti vrste tla." }] }]);
  expect(mentionSources(undefined)).toEqual([]);
});

it("gives the '@' menu the sources, their notes and 'Dodaj novi izvor…'; an empty list still offers the addition", () => {
  const trigger = { mode: "at", query: "sin", from: 1, to: 5 } as const;
  const rows = mentionSources([book], [{ sourceId: ID, id: "n1", page: "14", text: "Usporediti vrste tla." }]);
  const items = triggerItems(trigger, rows, { cite: () => {}, addSource: () => {} }, () => {});
  expect(items.map((i) => i.label)).toEqual(["Sintetični institut (2026)", "Sintetični institut (2026), str. 14", "Dodaj novi izvor…"]);
  expect(items.every((i) => !i.disabled)).toBe(true);
  const none = triggerItems({ ...trigger, query: "" }, [], { addSource: () => {} }, () => {});
  expect(none.map((i) => [i.id, i.disabled])).toEqual([["add", false]]);
});

it("adds a source to the work and cites it at the cursor in the same flow", () => {
  const v = view(stateWith("Mjesto za navod.", [book], 5));
  expect(addSourceAt(v, draft, NEW, true)).toBe("ok");
  const result = tiptapToCanonicalV2(v.state.doc.toJSON());
  expect(JSON.stringify(result)).toContain(NEW);
  expect((v.state.doc.attrs.sources as { id: string }[]).map((s) => s.id)).toEqual([ID, NEW]);
  let citations = 0;
  v.state.doc.descendants((n) => { if (n.type.name === "citation") citations += 1; });
  expect(citations).toBe(1);
});

it("refuses a combined save in a heading without leaving an extra source", () => {
  const { schema } = stateWith("Uvod");
  const doc = schema.nodeFromJSON({ type: "doc", attrs: { sources: [] }, content: [{
    type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Uvod" }] }] });
  const v = view(EditorState.create({ doc, selection: TextSelection.create(doc, 2) }));
  expect(addSourceAt(v, draft, NEW, true)).toBe("failed");
  expect(v.state.doc).toBe(doc);
  expect(addSourceAt(v, draft, NEW, false)).toBe("ok");
  expect(v.state.doc.attrs.sources).toHaveLength(1);
});

it.each([true, false])("preserves a selected passage when saving a source (cite %s)", (cite) => {
  const v = view(stateWith("Mjesto za navod.", []));
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 7, 1)));
  expect(addSourceAt(v, draft, NEW, cite)).toBe("ok");
  expect(v.state.doc.firstChild?.firstChild?.text).toBe(cite ? "Mjesto " : "Mjesto za navod.");
  if (cite) {
    expect(v.state.doc.nodeAt(8)?.attrs.sourceId).toBe(NEW);
    expect(v.state.doc.firstChild?.lastChild?.text).toBe(" za navod.");
  } else expect(v.state.selection.to).toBe(7);
});

it("adds only to the list for 'Samo u Literaturu'", () => {
  const v = view(stateWith("Tekst.", []));
  expect(addSourceAt(v, draft, NEW, false)).toBe("ok");
  let citations = 0;
  v.state.doc.descendants((n) => { if (n.type.name === "citation") citations += 1; });
  expect(citations).toBe(0);
});

it("refuses a source beyond the limit of the document", () => {
  const many = Array.from({ length: 500 }, (_, i) => ({ ...book, id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}` }));
  expect(addSourceTransaction(stateWith("x", many), draft, NEW)).toBe("limit");
});

it("finds the '[izvor]' marks in text order and walks to the next one, wrapping", () => {
  const state = stateWith("Prvo [izvor] pa [izvor] kraj.");
  const places = plainCitationPlaces(state.doc);
  expect(places).toEqual([6, 17]);
  expect(nextPlace(places, 1)).toBe(6);
  expect(nextPlace(places, 6)).toBe(17);
  expect(nextPlace(places, 17)).toBe(6);
  expect(nextPlace([], 3)).toBeNull();
});

describe("listedSources", () => {
  const id1 = "11111111-1111-4111-8111-111111111111";
  const id2 = "22222222-2222-4222-8222-222222222222";
  const doc = {
    attrs: { sources: [
      { id: id1, title: "Sintetična knjiga", year: 2020, authors: [{ kind: "person", family: "Horvat" }] },
      { id: id2, title: "Drugi sintetični članak", year: 2021, authors: [{ kind: "person", family: "Kovač" }] },
    ] },
    content: [{ type: "paragraph", content: [{ type: "citation", attrs: { sourceId: id1, locator: "3" } }] }],
  };
  it("marks which sources are cited", () => {
    expect(listedSources(doc)).toEqual([
      { id: id1, entry: "Horvat (2020). Sintetična knjiga", cited: true, title: "Sintetična knjiga", byline: "Horvat (2020)" },
      { id: id2, entry: "Kovač (2021). Drugi sintetični članak", cited: false, title: "Drugi sintetični članak", byline: "Kovač (2021)" },
    ]);
  });
  it("is empty without sources", () => expect(listedSources(null)).toEqual([]));
});

describe("the citations left as \"[izvor]\" and the sources of the list", () => {
  const citations = (state: EditorState) => {
    const found: string[] = [];
    state.doc.descendants((n) => { if (n.type.name === "citation") found.push(String(n.attrs.sourceId)); });
    return found;
  };

  it("links a place to a source: the marker becomes a citation and the count drops", () => {
    const state = stateWith("Prvo [izvor] pa kraj.");
    const [place] = plainCitationPlaces(state.doc);
    const tr = linkPlaceTransaction(state, place!, ID);
    expect(tr).not.toBeNull();
    const next = state.apply(tr!);
    expect(citations(next)).toEqual([ID]);
    expect(plainCitationPlaces(next.doc)).toEqual([]);
    expect(next.doc.textContent).toBe("Prvo  pa kraj.");
  });

  it("does not link a place that changed or a source that is not in the work", () => {
    const state = stateWith("Prvo [izvor] pa kraj.");
    expect(linkPlaceTransaction(state, 2, ID)).toBeNull();
    expect(linkPlaceTransaction(state, 6, NEW)).toBeNull();
    expect(linkPlaceTransaction(state, 999, ID)).toBeNull();
  });

  it("shows the text around the place on one line", () => {
    const state = stateWith("Prvo [izvor] pa kraj.");
    expect(placeExcerpt(state.doc, 6)).toBe("Prvo [izvor] pa kraj.");
    const long = stateWith(`${"a".repeat(60)} [izvor] ${"b".repeat(40)}`);
    const [at] = plainCitationPlaces(long.doc);
    expect(placeExcerpt(long.doc, at!)).toMatch(/^…a+ \[izvor\] b+…$/);
  });

  it("removes a cited source: its citations become \"[izvor]\" and the other source stays", () => {
    const other = { ...book, id: NEW, title: "Drugi vrt" };
    const linked = (() => {
      let s = stateWith("A [izvor] B [izvor] C [izvor]", [book, other]);
      const [p1, p2, p3] = plainCitationPlaces(s.doc);
      s = s.apply(linkPlaceTransaction(s, p3!, NEW)!);
      s = s.apply(linkPlaceTransaction(s, p2!, ID)!);
      return s.apply(linkPlaceTransaction(s, p1!, ID)!);
    })();
    expect(citationCount(linked.doc, ID)).toBe(2);
    const removal = removeSourceTransaction(linked, ID)!;
    // The "[izvor]" placeholders are the application's: they keep no kind of origin (ORIG-PREMJESTI-WEB).
    expect(originOfChange([removal], sourceOfChange([removal], NO_OBSERVATION))).toBeNull();
    const after = linked.apply(removal);
    expect(citations(after)).toEqual([NEW]);
    expect(plainCitationPlaces(after.doc)).toHaveLength(2);
    expect((after.doc.attrs.sources as { id: string }[]).map((s) => s.id)).toEqual([NEW]);
    expect(removeSourceTransaction(after, ID)).toBeNull();
  });

  it("edits a source in place, keeping its id and its citations", () => {
    let state = stateWith("A [izvor]");
    state = state.apply(linkPlaceTransaction(state, plainCitationPlaces(state.doc)[0]!, ID)!);
    const before = sourceDraftOf(state.doc.attrs.sources, ID);
    expect(before).toMatchObject({ type: "book", title: "Sintetični vrt" });
    expect(before).not.toHaveProperty("id");
    const after = state.apply(editSourceTransaction(state, ID, { ...before!, title: "Sintetični vrt, drugo izdanje" } as SourceDraft)!);
    expect(after.doc.attrs.sources).toEqual([{ ...book, title: "Sintetični vrt, drugo izdanje" }]);
    expect(citations(after)).toEqual([ID]);
    expect(editSourceTransaction(after, NEW, draft)).toBeNull();
    expect(sourceDraftOf([{ id: ID }], ID)).toBeNull();
  });

  it("gives the form no draft for a type it cannot draw", () => {
    for (const type of SOURCE_TYPES_V5) {
      const stored = { id: ID, type, title: "Izmišljeni naslov", authors: [{ family: "Primjerić" }] };
      expect(sourceDraftOf([stored], ID) !== null, type).toBe((SOURCE_TYPES as readonly string[]).includes(type));
    }
  });
});

it("counts typed citations with the '[izvor]' markers, as the text marks do", () => {
  const state = stateWith("Pčele (Horvat, 2020) i [izvor] kraj.");
  const places = unsourcedCitationPlaces(state.doc);
  expect(places.map((p) => p.marker)).toEqual([false, true]);
  expect(places.map((p) => p.pos)).toEqual([...places.map((p) => p.pos)].sort((a, b) => a - b));
});

describe("citedSourcesIn", () => {
  const schema = getSchema(createEditorExtensionsV2());
  const doc = schema.nodeFromJSON({ type: "doc", attrs: { sources: [book] }, content: [{
    type: "paragraph", attrs: { nodeId: "00000000-0000-4000-8000-000000000001" },
    content: [{ type: "text", text: "Sintetično " }, { type: "citation", attrs: { sourceId: ID, locator: "3" } }] }] });
  it("finds the sources cited in the range", () => {
    expect([...citedSourcesIn(doc, 0, doc.content.size)]).toEqual([ID]);
    expect([...citedSourcesIn(doc, 0, 2)]).toEqual([]);
  });
  it("keeps bounds from a longer, earlier document inside this one instead of throwing", () => {
    expect([...citedSourcesIn(doc, 0, doc.content.size + 500)]).toEqual([ID]);
    expect([...citedSourcesIn(doc, doc.content.size + 100, doc.content.size + 500)]).toEqual([]);
  });
});
