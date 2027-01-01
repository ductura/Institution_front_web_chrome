import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { findForbiddenTerms } from "../../../../../../../scripts/forbidden-terms/terms.ts";
import { FIXTURE_V4 } from "../../../../../../editor-core/src/document/document/fixture-v4.ts";
import { documentBlocks } from "../model";
import V4Blocks, { Run } from "./V4Blocks";
import { richContent } from "../../../shared/work-paper/RichSheet";
import examples from "../../../../../../editor-core/src/document/document/table-list-v5.vectors.json" with { type: "json" };
import { v4ViewMessages } from "../../../shared/work-paper/messages.hr";

const json = (doc: unknown) => JSON.stringify(doc);
const html = (document: string) => {
  const view = documentBlocks(document);
  if (view.kind !== "v4") throw new Error(`not v4: ${view.kind}`);
  return renderToStaticMarkup(createElement(V4Blocks, { document: view.document }));
};

describe("teacher's read-only view of a v4 document", () => {
  it("shows every block of the fixture", () => {
    const out = html(json(FIXTURE_V4));
    expect(out).toContain("Kućno kompostiranje");
    expect(out).toContain('class="katex"'); // block and inline formula, KaTeX
    expect(out).toContain('data-line="2"'); // code with line numbers
    expect(out).toContain("def prosjek");
    expect(out).toContain("Prosjek");
    expect(out).toContain('data-box="theorem"');
    expect(out).toContain("Svaki konačan skup je ograničen.");
    // The one look of a table on every sheet (table-sheet.css).
    expect(out).toContain('<div data-rich="table"><table>');
    expect(out).toContain("Sintetični Grad");
    expect(out).toContain('data-image="true"');
    expect(out).toContain("Kompostište u dvorištu");
    expect(out).toContain("<hr");
  });

  it("numbers list items from the block order, a run restarting after another block", () => {
    const item = (n: number) => ({
      type: "orderedItem", id: `aaaaaaaa-aaaa-4aaa-8aaa-0000000001${n}0`, children: [{ type: "text", text: `Stavka ${n}`, marks: [] }],
    });
    const out = html(json({ ...FIXTURE_V4, nodes: [item(1), item(2), { type: "paragraph", id: "aaaaaaaa-aaaa-4aaa-8aaa-000000000199", children: [] }, item(3)] }));
    const plain = out.replace(/<[^>]+>/g, "");
    expect(plain).toMatch(/1\. ?Stavka 1/);
    expect(plain).toMatch(/2\. ?Stavka 2/);
    expect(plain).toMatch(/1\. ?Stavka 3/);
  });

  it("leaves the MathML readable: no role or label on the formula wrapper", () => {
    const out = html(json(FIXTURE_V4));
    expect(out).toContain("<math");
    expect(out).not.toContain('role="math"');
  });

  it("draws with the same KaTeX stylesheet as the editor, whose fonts all exist, with no external URL", () => {
    const file = createRequire(import.meta.url).resolve("katex/dist/katex.min.css");
    const dir = dirname(file);
    const css = readFileSync(file, "utf8");
    // Loaded where every formula is painted; the view has no copy of its own, which would fall behind the package.
    const paint = readFileSync(join(import.meta.dirname, "../../../editor/formula/paint.ts"), "utf8");
    expect(paint).toContain('import "katex/dist/katex.min.css"');
    expect(paint).toContain('import "./formula.css"');
    expect(readFileSync(join(import.meta.dirname, "V4Blocks.tsx"), "utf8")).not.toMatch(/import "[^"]*katex[^"]*"/);
    expect(existsSync(join(import.meta.dirname, "katex"))).toBe(false);
    expect(css).toContain(".katex-html");
    expect(css).not.toMatch(/https?:|\/\//);
    const fonts = [...css.matchAll(/url\(([^)]+)\)/g)].map((m) => m[1]!);
    expect(fonts.length).toBeGreaterThan(10);
    for (const f of fonts) expect({ f, ok: existsSync(join(dir, f)) }).toEqual({ f, ok: true });
  });

  it("renders a local image canvas and never embeds executable code or links", () => {
    const out = html(json(FIXTURE_V4));
    expect(out).toContain("<canvas");
    expect(out).not.toMatch(/<img\b|<a\b|href=|<script/);
    expect(out).toContain(v4ViewMessages.codeRunNote);
  });

  it("shows an invalid formula as its source with a note, never throws", () => {
    const doc = { ...FIXTURE_V4, nodes: [{ type: "formula", id: FIXTURE_V4.nodes[2]!.id, tex: "\\frac{1" }] };
    const out = html(json(doc));
    expect(out).toContain("\\frac{1");
    expect(out).toContain(v4ViewMessages.formulaInvalid);
  });

  it("an unknown (v6) document, a damaged v4 one and bad JSON are unreadable, not empty", () => {
    // ED-OGL-POPISI: v5 is now read (see submitted-text-v5.test.ts); v6 is the next unknown version.
    expect(documentBlocks(json({ ...FIXTURE_V4, schemaVersion: 6 })).kind).toBe("unreadable");
    expect(documentBlocks(json({ ...FIXTURE_V4, schemaVersion: 5 })).kind).toBe("v4");
    expect(documentBlocks(json({ ...FIXTURE_V4, nodes: [{ type: "codeBlock", id: "x", children: [] }] })).kind).toBe("unreadable");
    expect(documentBlocks(json({ ...FIXTURE_V4, nodes: [{ type: "script", id: "x" }] })).kind).toBe("unreadable");
    expect(documentBlocks(json({ ...FIXTURE_V4, nodes: "x" })).kind).toBe("unreadable");
    expect(documentBlocks("{").kind).toBe("unreadable");
    expect(documentBlocks("null").kind).toBe("unreadable");
  });

  it("keeps v1 and v2 reading as before", () => {
    const v1 = documentBlocks(json({ schemaVersion: 1, nodes: [{ type: "paragraph", children: [{ type: "text", text: "Tekst" }] }] }));
    expect(v1).toEqual({ kind: "ready", blocks: [{ kind: "paragraph", text: "Tekst" }] });
    expect(documentBlocks(json({ schemaVersion: 3, nodes: [] })).kind).toBe("unreadable");
  });

  it("copy has no forbidden terms", () => {
    expect(findForbiddenTerms(JSON.stringify(v4ViewMessages))).toEqual([]);
  });
});

it("inherits each axis separately on both the submitted and replay sheets", () => {
  const example = examples.documentsV5.find(test => test.name === "v5-table-cell-aligns")!;
  const view = documentBlocks(json(example.value));
  if (view.kind !== "v4" || view.document.schemaVersion !== 5) throw new Error("expected a v5 table");
  const table = view.document.nodes[0]!;
  if (table.type !== "table") throw new Error("expected a table");
  for (const out of [html(json(example.value)), renderToStaticMarkup(richContent(table, 1, []))]) {
    expect(out).toContain('style="text-align:center;vertical-align:bottom">Grad');
    expect(out).toContain('style="text-align:center;vertical-align:middle">Udio');
    expect(out).toContain('style="text-align:left;vertical-align:bottom">Osijek');
    expect(out).toContain('style="text-align:right;vertical-align:top">12');
  }
});

describe("colored text in submitted work", () => {
  it("is shown in its color, mixed with the ink of the sheet", () => {
    const out = renderToStaticMarkup(createElement(Run, { node: { text: "Plavo", marks: [{ type: "textColor", color: "blue" }] } }));
    expect(out).toBe('<span style="color:color-mix(in srgb, #1849dc 60%, currentColor)">Plavo</span>');
  });
});
