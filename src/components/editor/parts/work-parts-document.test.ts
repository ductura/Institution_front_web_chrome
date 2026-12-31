import { Schema, type Node } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { afterEach, expect, it, vi } from "vitest";

import { workPartsMessages as t } from "./messages.hr";
import { overwritesWorkPart, readWorkParts, readWorkPartsDisplay, workPartPositions, writeWorkParts, writeWorkPartsDisplay } from "./work-parts-document";
import type { WorkParts } from "./WorkPartsDialog";

const display = { abbreviations: false, romanNumerals: false, endnotes: false, index: false };
const schema = new Schema({
  marks: { bold: {} },
  nodes: {
    doc: { content: "block+" },
    heading: { group: "block", content: "text*", attrs: { level: { default: 2 } } },
    paragraph: { group: "block", content: "text*" },
    text: {},
  },
});
const heading = (title: string, level = 2) => schema.node("heading", { level }, schema.text(title));
const paragraph = (text: string) => schema.node("paragraph", null, schema.text(text));
const document = (...nodes: Node[]) => schema.node("doc", null, nodes);
const sections: WorkParts = {
  ...display,
  declaration: { enabled: true, text: "" },
  dedication: { enabled: true, text: "Mojoj obitelji." },
  acknowledgments: { enabled: true, text: "Prva ogledna rečenica.\nDruga ogledna rečenica." },
  biography: { enabled: true, text: "Ogledni životopis." },
};

afterEach(() => vi.unstubAllGlobals());

it("places front and back sections around existing content as ordinary document nodes", () => {
  const title = heading("Ogledni rad", 1);
  const chapter = heading("Pokus");
  const body = paragraph("Ogledni opis pokusa.");
  const tr = EditorState.create({ doc: document(title, chapter, body) }).tr;

  expect(writeWorkParts(tr, sections)).toBe(true);
  expect(tr.doc.eq(document(
    title, heading(t.declaration), paragraph(t.declarationTemplate),
    heading(t.dedication), paragraph("Mojoj obitelji."),
    heading(t.acknowledgments), paragraph("Prva ogledna rečenica."), paragraph("Druga ogledna rečenica."),
    chapter, body, heading(t.biography), paragraph("Ogledni životopis."),
  ))).toBe(true);
  expect(readWorkParts(tr.doc, display)?.acknowledgments).toEqual(sections.acknowledgments);
});

it("maps edits to several existing sections without touching the following chapter", () => {
  const chapter = heading("Ogledni uvod");
  const body = paragraph("Ogledna građa.");
  const tr = EditorState.create({ doc: document(
    heading(t.declaration), paragraph(t.declarationTemplate),
    heading(t.acknowledgments), paragraph("Stara zahvala."),
    chapter, body,
  ) }).tr;

  expect(writeWorkParts(tr, {
    ...sections, declaration: { enabled: false, text: "" }, biography: { enabled: false, text: "" },
  })).toBe(true);
  expect(tr.doc.eq(document(
    heading(t.dedication), paragraph("Mojoj obitelji."),
    heading(t.acknowledgments), paragraph("Prva ogledna rečenica."), paragraph("Druga ogledna rečenica."), chapter, body,
  ))).toBe(true);
});

it("keeps a same-name work title and ordinary internal subheading outside the work parts", () => {
  const title = heading(t.acknowledgments, 1);
  const chapter = heading("Pokus");
  const ordinary = heading(t.acknowledgments);
  const body = paragraph("Ogledni opis pokusa.");
  const next = heading("Zaključak");
  const doc = document(title, chapter, ordinary, body, next);
  const tr = EditorState.create({ doc }).tr;
  const original = readWorkParts(doc, display)!;
  expect(workPartPositions(doc)).toEqual({});
  expect(original.acknowledgments.enabled).toBe(false);

  const enable = { ...original, acknowledgments: { enabled: true, text: "Ogledna zahvala." } };
  expect(overwritesWorkPart(original, enable)).toBe(false);
  expect(writeWorkParts(tr, enable)).toBe(true);
  expect(tr.doc.eq(document(title, heading(t.acknowledgments), paragraph("Ogledna zahvala."), chapter, ordinary, body, next))).toBe(true);
  expect(workPartPositions(tr.doc).acknowledgments?.from).toBe(title.nodeSize);
  expect(readWorkParts(tr.doc, display)?.acknowledgments).toEqual(enable.acknowledgments);
});

it("refuses to absorb unheaded prose into a new dedication", () => {
  const doc = document(heading("Naslov", 1), paragraph("Tekst rada bez naslova poglavlja."));
  const tr = EditorState.create({ doc }).tr;
  expect(writeWorkParts(tr, sections)).toBe(false);
  expect(tr.docChanged).toBe(false);
});

it("edits a dedication in place and keeps both adjacent parts intact", () => {
  const doc = document(heading(t.declaration), paragraph("Izjava."), heading(t.dedication), paragraph("Obitelji."),
    heading(t.acknowledgments), paragraph("Hvala."), heading("Uvod"), paragraph("Tekst."));
  const original = readWorkParts(doc, display)!;
  const next = { ...original, dedication: { enabled: true, text: "Prijateljima.\nObitelji." } };
  expect(overwritesWorkPart(original, next)).toBe(true);
  const tr = EditorState.create({ doc }).tr;
  expect(writeWorkParts(tr, next)).toBe(true);
  expect(readWorkParts(tr.doc, display)).toEqual(next);
  const again = EditorState.create({ doc: tr.doc }).tr;
  expect(writeWorkParts(again, next)).toBe(true);
  expect(again.docChanged).toBe(false);
  expect(again.doc.lastChild).toBe(doc.lastChild);
});

it("requires confirmation only for changes to existing same-position text", () => {
  const doc = document(heading("Ogledni rad", 1), heading(t.acknowledgments), paragraph("Ogledni odjeljak."), heading("Uvod"));
  const original = readWorkParts(doc, display)!;
  expect(original.acknowledgments).toEqual({ enabled: true, text: "Ogledni odjeljak." });
  expect(overwritesWorkPart(original, { ...original, endnotes: true })).toBe(false);
  expect(overwritesWorkPart(original, { ...original, acknowledgments: { enabled: false, text: original.acknowledgments.text } })).toBe(true);
  expect(overwritesWorkPart(original, { ...original, acknowledgments: { enabled: true, text: "Drukčiji tekst." } })).toBe(true);
});

it("protects an ambiguous document with duplicate section headings", () => {
  const doc = document(heading(t.biography), paragraph("Prvi primjer."), heading(t.biography), paragraph("Drugi primjer."));
  const tr = EditorState.create({ doc }).tr;
  expect(readWorkParts(doc, display)).toBeNull();
  expect(writeWorkParts(tr, sections)).toBe(false);
  expect(tr.doc.eq(doc)).toBe(true);
});

it("keeps reversed opening parts outside destructive edits", () => {
  const doc = document(heading(t.acknowledgments), paragraph("Ogledna građa."), heading(t.declaration));
  const tr = EditorState.create({ doc }).tr;
  expect(workPartPositions(doc)).toEqual({});
  expect(readWorkParts(doc, display)).toBeNull();
  expect(writeWorkParts(tr, sections)).toBe(false);
  expect(tr.doc.eq(doc)).toBe(true);
});

it("keeps formatting when another part changes and refuses to flatten a formatted part", () => {
  const bio = schema.node("paragraph", null, schema.text("Ogledni životopis.", [schema.mark("bold")]));
  const doc = document(heading(t.biography), bio);
  const tr = EditorState.create({ doc }).tr;
  expect(writeWorkParts(tr, sections)).toBe(true);
  expect(tr.doc.lastChild).toBe(bio);

  const edited = EditorState.create({ doc }).tr;
  const parts = readWorkParts(doc, display)!;
  expect(writeWorkParts(edited, { ...parts, biography: { enabled: true, text: "Drugi ogledni životopis." } })).toBe(false);
  expect(edited.doc.eq(doc)).toBe(true);
});

it("stores only the four display switches and isolates them per work", () => {
  const stored = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => stored.get(key), setItem: stored.set.bind(stored) });
  const next = { ...sections, romanNumerals: true };
  expect(writeWorkPartsDisplay("demo-work", display, next)).toBe(true);
  expect(readWorkPartsDisplay("demo-work")).toEqual({ ...display, romanNumerals: true });
  expect(readWorkPartsDisplay("other-demo-work")).toEqual(display);
  expect(JSON.parse(stored.get("demo-work")!)).toEqual({ ...display, romanNumerals: true });
});
