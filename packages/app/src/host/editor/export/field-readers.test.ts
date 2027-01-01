// @vitest-environment jsdom
// ED-POB-132: every reader and every export shows a field by its value, or by its name where the value cannot be known. Synthetic examples only.
import { createElement } from "react";
import { prerender } from "react-dom/static";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { atomLabel } from "@/components/teacher/LiveText";
import type { DocumentNodeV3 } from "@/domain/document";
import { FIELD_LABELS, fieldDate } from "@/domain/document/fields";
import type { CanonicalDocumentV5, FieldKind } from "../../../../../editor-core/src/document/document/schema";
import { validateDocumentV5 } from "../../../../../editor-core/src/document/document/validate-v4";
import { citationStyleOf, DEFAULT_STYLE_ID } from "../citation-styles/catalog";
import { exportLocalDocx, exportLocalPrint, type LocalExportInput } from "./local-export";
import { readZip } from "./local-lekta.mjs";
import { buildTei } from "../ogl-alati/tei";
import { buildTex } from "../stem/latex";
import { texCitationsOf } from "../stem/latex-export-menu";
import { documentBlocks } from "../../teacher/submissions/model";
import V4Blocks from "../../teacher/submissions/v4-view/V4Blocks";
import { PaperSheet } from "../../shared/work-paper/PaperSheet";
import { savedWork } from "../../shared/work-paper/saved-work";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const field = (kind: FieldKind) => ({ type: "field", field: kind });
const text = (value: string) => ({ type: "text", text: value, marks: [] });
const docOf = (...nodes: unknown[]) => {
  const checked = validateDocumentV5({ schemaVersion: 5, sources: [], nodes });
  if (!checked.ok) throw new Error(JSON.stringify(checked.errors));
  return checked.doc as CanonicalDocumentV5;
};
const heading = { type: "heading", id: id(1), level: 1, children: [text("Uvod & cilj "), field("date")] };
const doc = docOf(heading,
  { type: "paragraph", id: id(2), children: [field("chapter"), text("|"), field("pageCount"), text("|"), field("wordCount")] });
// "Uvod", "&", "cilj" and the two bars between the fields.
const WORDS = "5";
const today = () => fieldDate(new Date())!;
const citations = texCitationsOf(citationStyleOf(DEFAULT_STYLE_ID)!, []);
const input: LocalExportInput = { doc, title: "Ogledni rad", citations, read: async () => { throw new Error("no attachment here"); } };
const page = (markup: string) => new DOMParser().parseFromString(markup, "text/html");
const shown = (markup: string) => [...page(markup).querySelectorAll('[data-atom="field"]')].map((node) => node.textContent);

it("shows the teacher the chapter and the words, and names the date it is not told", () => {
  const view = documentBlocks(JSON.stringify(doc));
  if (view.kind !== "v4") throw new Error(view.kind);
  expect(shown(renderToStaticMarkup(createElement(V4Blocks, { document: view.document }))))
    .toEqual([FIELD_LABELS.date, "Uvod & cilj", FIELD_LABELS.pageCount, WORDS]);
  const wordCount = doc.nodes[1]!.type === "paragraph" ? doc.nodes[1]!.children[4]! : null;
  if (wordCount?.type !== "field") throw new Error("Unexpected node");
  expect(atomLabel(wordCount, doc)).toBe(WORDS);
});

it("names every field on the sheet of the replay", async () => {
  const nodes = savedWork(JSON.stringify(doc))!.nodes as DocumentNodeV3[];
  const { prelude } = await prerender(createElement(PaperSheet, { label: "Rad", nodes }));
  expect(shown(await new Response(prelude).text()))
    .toEqual([FIELD_LABELS.date, FIELD_LABELS.chapter, FIELD_LABELS.pageCount, FIELD_LABELS.wordCount]);
});

it("goes into Word as text, the two counts as fields Word counts itself", async () => {
  const out = await exportLocalDocx(input);
  if (!out.ok) throw new Error(out.reason);
  const entries = await readZip(new Uint8Array(await out.blob.arrayBuffer()));
  const xml = new TextDecoder().decode(entries.find((entry) => entry.name === "word/document.xml")!.data);
  const body = new DOMParser().parseFromString(xml, "application/xml");
  expect(body.querySelector("parsererror")).toBeNull();
  const live = [...body.getElementsByTagName("w:fldSimple")].map((node) => [node.getAttribute("w:instr")!.trim(), node.getAttribute("w:dirty"), node.textContent]);
  expect(live).toEqual([["NUMPAGES", "true", FIELD_LABELS.pageCount], ["NUMWORDS", "true", WORDS]]);
  const lines = [...body.getElementsByTagName("w:p")].map((p) => p.textContent);
  expect(lines).toContain(`1. Uvod & cilj ${today()}`);
  expect(lines).toContain(`Uvod & cilj|${FIELD_LABELS.pageCount}|${WORDS}`);
});

it("goes into print, LaTeX and TEI", async () => {
  const print = await exportLocalPrint(input);
  if (!print.ok) throw new Error(print.reason);
  expect(page(print.html).body.textContent).toContain(`Uvod & cilj ${today()}`);
  expect(page(print.html).body.textContent).toContain(`Uvod & cilj|${FIELD_LABELS.pageCount}|${WORDS}`);

  const tex = buildTex({ ...doc, sources: [] }, { title: "Ogledni rad", citations });
  expect(tex).toContain("Uvod \\& cilj|\\pageref{LastPage}|5");
  expect(tex).toContain("\\usepackage{lastpage}");
  expect(buildTex({ ...docOf(heading), sources: [] }, { title: "Ogledni rad", citations })).not.toContain("lastpage");

  const tei = new DOMParser().parseFromString(buildTei(doc, "Ogledni rad", new Map()), "application/xml");
  expect(tei.querySelector("parsererror")).toBeNull();
  expect([...tei.querySelectorAll("seg[type=field]")].map((seg) => [seg.getAttribute("subtype"), seg.textContent]))
    .toEqual([["date", today()], ["chapter", "Uvod & cilj"], ["pageCount", FIELD_LABELS.pageCount], ["wordCount", WORDS]]);
});
