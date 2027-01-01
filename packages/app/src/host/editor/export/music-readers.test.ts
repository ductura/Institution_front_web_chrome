// @vitest-environment jsdom
// ED-POB-159: every reader and every export shows a score by its title and its source. Synthetic examples only.
import { createElement } from "react";
import { prerender } from "react-dom/static";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, expect, it } from "vitest";

import { replayBlocks } from "@/components/replay/replay-view";
import type { DocumentNodeV3 } from "@/domain/document";
import { canonicalToTiptapV5 } from "@/editor/interop-v4";
import type { CanonicalDocumentV5 } from "../../../../../editor-core/src/document/document/schema";
import { validateDocumentV5 } from "../../../../../editor-core/src/document/document/validate-v4";
import { citationStyleOf, DEFAULT_STYLE_ID } from "../citation-styles/catalog";
import { exportLocalDocx, exportLocalPrint, type LocalExportInput } from "./local-export";
import { readZip } from "./local-lekta.mjs";
import { buildTei } from "../ogl-alati/tei";
import { buildTex } from "../stem/latex";
import { texCitationsOf } from "../stem/latex-export-menu";
import { chapterDifferences } from "../../teacher/n09/chapter-differences";
import { documentBlocks } from "../../teacher/submissions/model";
import V4Blocks from "../../teacher/submissions/v4-view/V4Blocks";
import { comparePages } from "../../shared/work-paper/comparison";
import { PaperSheet } from "../../shared/work-paper/PaperSheet";
import { savedWork } from "../../shared/work-paper/saved-work";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const SOURCE = "X:1\nK:C\n\tC<D & E|";
const heading = { type: "heading", id: id(1), level: 1, children: [{ type: "text", text: "Uvod", marks: [] }] };
const named = { type: "music", id: id(2), notation: "abc", source: SOURCE, caption: "Ljestvica" };
const bare = { type: "music", id: id(3), notation: "musicxml", source: "<score-partwise/>" };
const docOf = (...nodes: unknown[]) => {
  const checked = validateDocumentV5({ schemaVersion: 5, sources: [], nodes });
  if (!checked.ok) throw new Error(JSON.stringify(checked.errors));
  return checked.doc as CanonicalDocumentV5;
};
const doc = docOf(heading, named, bare);
const citations = texCitationsOf(citationStyleOf(DEFAULT_STYLE_ID)!, []);
const input: LocalExportInput = { doc, title: "Ogledni rad", citations, read: async () => { throw new Error("no attachment here"); } };
const page = (markup: string) => new DOMParser().parseFromString(markup, "text/html");
const codes = (markup: string) => [...page(markup).querySelectorAll("pre")].map((pre) => pre.textContent);

beforeAll(() => { expect(doc.nodes).toHaveLength(3); });

it("stands on the teacher's sheet and on the sheet of the replay", async () => {
  const view = documentBlocks(JSON.stringify(doc));
  if (view.kind !== "v4") throw new Error(view.kind);
  const teacher = renderToStaticMarkup(createElement(V4Blocks, { document: view.document }));
  expect(codes(teacher)).toEqual([SOURCE, bare.source]);
  expect([...page(teacher).querySelectorAll("figcaption")].map((node) => node.textContent)).toEqual(["Ljestvica", "Notni zapis"]);

  const nodes = savedWork(JSON.stringify(doc))!.nodes as DocumentNodeV3[];
  const { prelude } = await prerender(createElement(PaperSheet, { label: "Rad", nodes }));
  const sheet = await new Response(prelude).text();
  expect(codes(sheet)).toEqual([SOURCE, bare.source]);
  expect(sheet).toContain("Notni zapis");
});

it("a changed source is a change of its chapter", () => {
  const blocks = (work: CanonicalDocumentV5) => replayBlocks(canonicalToTiptapV5(work))!;
  const before = blocks(doc);
  const after = blocks(docOf(heading, { ...named, source: `${SOURCE}F` }, bare));
  expect(chapterDifferences(before, after, comparePages(before, after))).toMatchObject([{ label: "Uvod", changed: true, added: 1, removed: 0 }]);
  expect(chapterDifferences(before, before, comparePages(before, before))).toMatchObject([{ changed: false }]);
});

it("goes into Word with every line and tab, its title above it", async () => {
  const out = await exportLocalDocx(input);
  if (!out.ok) throw new Error(out.reason);
  const entries = await readZip(new Uint8Array(await out.blob.arrayBuffer()));
  const xml = new TextDecoder().decode(entries.find((entry) => entry.name === "word/document.xml")!.data);
  const body = new DOMParser().parseFromString(xml, "application/xml");
  expect(body.querySelector("parsererror")).toBeNull();
  const styled = (style: string) => [...body.getElementsByTagName("w:p")].filter((p) => p.getElementsByTagName("w:pStyle")[0]?.getAttribute("w:val") === style);
  const read = (p: Element) => [...p.getElementsByTagName("*")]
    .map((node) => ({ "w:br": "\n", "w:tab": "\t", "w:t": node.textContent })[node.tagName] ?? "").join("");
  expect(styled("Code").map(read)).toEqual([SOURCE, bare.source]);
  expect(styled("Caption").map(read)).toEqual(["Ljestvica"]);
});

it("goes into print, LaTeX and TEI as it was written", async () => {
  const print = await exportLocalPrint(input);
  if (!print.ok) throw new Error(print.reason);
  expect(codes(print.html)).toEqual([SOURCE, bare.source]);
  expect(print.html).toContain('<p class="caption">Ljestvica</p>');

  const tex = buildTex({ ...doc, sources: [] }, { title: "Ogledni rad", citations });
  expect(tex).toContain(`title={Ljestvica}]\n${SOURCE}\n\\end{lstlisting}`);
  expect(tex).toContain(`${bare.source}\n\\end{lstlisting}`);

  const tei = new DOMParser().parseFromString(buildTei(doc, "Ogledni rad", new Map()), "application/xml");
  expect(tei.querySelector("parsererror")).toBeNull();
  expect([...tei.querySelectorAll("ab[type=music] code")].map((code) => [code.getAttribute("lang"), code.textContent]))
    .toEqual([["abc", SOURCE], ["musicxml", bare.source]]);
  expect([...tei.querySelectorAll("ab[type=music] label")].map((label) => label.textContent)).toEqual(["Ljestvica"]);
});
