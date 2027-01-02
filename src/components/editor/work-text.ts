import type { Node as PmNode } from "@tiptap/pm/model";

import { footnoteWords, type FootnoteLike } from "@/domain/citation/footnote-words";
import type { CitationNodeV3, FieldKind } from "@/domain/document";
import { cellCitationAt } from "@/domain/document/schema";
import { FIELD_LABELS } from "@/domain/document/fields";
import { crossReferenceTargets } from "@/editor/cross-references";
import { citationLabel } from "@/lib/document/citation-label";
import { sourceLine } from "../../../packages/editor-core/src/document/source-line";

const str = (value: unknown): string => (typeof value === "string" ? value : "");
const lines = (...all: string[]): string => all.filter((line) => line !== "").join("\n");
/** A cell stays in its column and its row. */
const cellText = (cell: unknown): string => str(cell).replace(/[\t\r\n]+/g, " ");
const rowsText = (rows: unknown, cited: (row: number, column: number) => string): string =>
  Array.isArray(rows) ? rows.map((row: unknown, r) => (Array.isArray(row)
    ? row.map((cell, c) => [cellText(cell), cited(r, c)].filter(Boolean).join(" ")).join("\t") : "")).join("\n") : "";

/**
 * The work as plain text: blocks separated by an empty line, with the text its nodes keep in attributes. A table is its
 * title, a line per row with the cells separated by a tab, and its source; a picture its title, description and source;
 * a formula its TeX; music its title and its source; code has its title above it. Citations, cross references and fields read as on the sheet. A footnote leaves
 * "[n]" in its place and the list "[n] text" follows at the end. It reads a document, so no open editor is needed.
 */
export function workText(doc: PmNode): string {
  const sources: unknown[] = Array.isArray(doc.attrs.sources) ? doc.attrs.sources : [];
  const cite = (citation: Pick<CitationNodeV3, "sourceId" | "locator">) => citationLabel({ sourceId: citation.sourceId, locator: citation.locator ?? undefined }, sources);
  const targets = crossReferenceTargets(doc);
  const notes: string[] = [];
  /** "Tablica 1. Naslov", as a cross reference names it. */
  const title = (node: PmNode, field: "title" | "caption"): string => {
    const own = str(node.attrs[field]);
    return own === "" ? "" : targets.find(({ id }) => id === node.attrs.nodeId)?.label ?? own;
  };
  const source = (node: PmNode): string => (str(node.attrs.source) === "" ? "" : sourceLine(str(node.attrs.source)));
  const atom = (node: PmNode): string => {
    switch (node.type.name) {
      case "footnote":
        notes.push(footnoteWords(node.attrs as FootnoteLike, cite));
        return `[${notes.length}]`;
      case "citation": return cite(node.attrs as CitationNodeV3);
      case "crossReference": return targets.find(({ id }) => id === node.attrs.targetId)?.text ?? "";
      case "field": return FIELD_LABELS[node.attrs.field as FieldKind];
      case "inlineFormula":
      case "formula": return str(node.attrs.tex);
      case "music": return lines(str(node.attrs.caption), str(node.attrs.source));
      case "table": return lines(title(node, "title"), rowsText(node.attrs.rows, (row, column) => {
        const own = cellCitationAt(node.attrs, row, column);
        return own ? cite(own) : "";
      }), source(node));
      case "image": return lines(title(node, "title"), str(node.attrs.alt), source(node));
      default: return "";
    }
  };
  const blocks: string[] = [];
  doc.forEach((node) => {
    if (node.isLeaf) {
      const text = atom(node);
      if (text !== "") blocks.push(text);
    } else {
      const text = node.textBetween(0, node.content.size, "\n\n", atom);
      blocks.push(node.type.name === "codeBlock" ? lines(title(node, "caption"), text) : text);
    }
  });
  const body = blocks.join("\n\n");
  return notes.length === 0 ? body : `${body}\n\n${notes.map((text, i) => `[${i + 1}] ${text}`).join("\n")}`;
}
