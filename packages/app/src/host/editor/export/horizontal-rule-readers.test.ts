// @vitest-environment jsdom
// Contract v5 §2.36 (ED-POB-121): every export and reader keeps the horizontal rule apart from a page break.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { replayBlocks } from "@/components/replay/replay-view";
import { canonicalToTiptapV5 } from "@/editor/interop-v4";
import type { CanonicalDocumentV5 } from "../../../../../editor-core/src/document/document/schema";
import { validateDocumentV5 } from "../../../../../editor-core/src/document/document/validate-v4";
import { citationStyleOf, DEFAULT_STYLE_ID } from "../citation-styles/catalog";
import { exportLocalDocx, exportLocalPrint, type LocalExportInput } from "./local-export";
import { readZip } from "./local-lekta.mjs";
import { buildTei } from "../ogl-alati/tei";
import { buildTex } from "../stem/latex";
import { texCitationsOf } from "../stem/latex-export-menu";
import { documentBlocks } from "../../teacher/submissions/model";
import V4Blocks from "../../teacher/submissions/v4-view/V4Blocks";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const checked = validateDocumentV5({ schemaVersion: 5, sources: [], nodes: [
  { type: "paragraph", id: id(1), children: [{ type: "text", text: "Prije.", marks: [] }] },
  { type: "horizontalRule", id: id(2) },
] });
if (!checked.ok) throw new Error(JSON.stringify(checked.errors));
const doc = checked.doc as CanonicalDocumentV5;
const citations = texCitationsOf(citationStyleOf(DEFAULT_STYLE_ID)!, []);
const input: LocalExportInput = { doc, title: "Ogledni rad", citations, read: async () => { throw new Error("no attachment here"); } };

it("is drawn as a line in Word, print, LaTeX and TEI", async () => {
  const out = await exportLocalDocx(input);
  if (!out.ok) throw new Error(out.reason);
  const entries = await readZip(new Uint8Array(await out.blob.arrayBuffer()));
  const word = new TextDecoder().decode(entries.find((entry) => entry.name === "word/document.xml")!.data);
  expect(word).toContain("<w:pBdr><w:bottom ");
  expect(word).not.toContain('w:type="page"');
  const print = await exportLocalPrint(input);
  if (!print.ok) throw new Error(print.reason);
  expect(print.html).toContain("<hr>");
  expect(buildTex({ ...doc, sources: [] }, { title: "Ogledni rad", citations })).toContain("\\rule{\\linewidth}");
  expect(buildTei(doc, "Ogledni rad", new Map())).toContain('unit="rule"');
});

it("stands on the teacher's sheet and keeps its place in the replay", () => {
  const view = documentBlocks(JSON.stringify(doc));
  if (view.kind !== "v4") throw new Error(view.kind);
  expect(renderToStaticMarkup(createElement(V4Blocks, { document: view.document }))).toContain('<hr data-rule=""/>');
  expect(replayBlocks(canonicalToTiptapV5(doc))!.map((node) => node.id)).toEqual([id(1), id(2)]);
});
