"use client";

import { INDENT_STEP_CM } from "../../../../../editor-core/src/lists/indent-step";
import { tableAlignment } from "../../../../../editor-core/src/document/document/table-alignment";
import { cellCitationAt, textColorCss, underlineCss, type CellCitationNode } from "../../../../../editor-core/src/document/document/schema";
import { lazy, Suspense, type CSSProperties, type ReactNode } from "react";
import type { DocumentNodeV4, TextNodeV4, TableNode } from "@/domain/document/schema";
import { replayAlignment } from "@/components/replay/replay-view";
import { layoutCss } from "../../../../../editor-core/src/document/document/layout-css";
import { sourceLine } from "../../../../../editor-core/src/document/source-line";
import { captionText } from "../../editor/toc/caption-text";
import { tocHr } from "../../editor/toc/messages.hr";
import { v4ViewMessages as text } from "./messages.hr";
import "../../editor/table/table-sheet.css";
import type { TableChange, Words } from "./table-changes";
import styles from "./RichSheet.module.css";

const Formula = lazy(async () => ({ default: (await import("./Formula")).Formula }));
const ImageBlock = lazy(() => import("./V4Image"));

export function Equation({ tex, display = false, number, node }: { tex: string; display?: boolean; number?: string | undefined; node?: object | undefined }) {
  return <Suspense fallback={<code>{tex}</code>}><Formula tex={tex} display={display} number={number} node={node} /></Suspense>;
}

// Apply the original styling within each insertion or paste, preserving the replay's caret.
export function markedRun(marks: TextNodeV4["marks"], content: ReactNode) {
  let out = content;
  for (const mark of marks) {
    if (mark === "underline") out = <u>{out}</u>;
    if (mark === "strike") out = <s>{out}</s>;
    if (typeof mark === "object" && mark.type === "underlineStyle") out = <span style={underlineCss(mark.style, mark.color)}>{out}</span>;
    if (mark === "sub") out = <sub>{out}</sub>;
    if (mark === "sup") out = <sup>{out}</sup>;
    if (mark === "smallCaps") out = <span style={{ fontVariantCaps: "small-caps" }}>{out}</span>;
    if (typeof mark === "object" && mark.type === "textColor") out = <span style={{ color: textColorCss(mark.color) }}>{out}</span>;
    if (typeof mark === "object" && mark.type === "letterSpacing") out = <span style={{ letterSpacing: `${mark.twips / 20}pt` }}>{out}</span>;
    if (typeof mark === "object" && mark.type === "lang") out = <span lang={mark.lang}>{out}</span>;
    if (typeof mark === "object" && mark.type === "highlight") out = <mark style={{ backgroundColor: mark.color, color: "#191917" }}>{out}</mark>;
  }
  return out;
}

/** What stood there and what stands there now, in the marks of the text. */
function Both({ was, now }: { was: string | null; now: string | null }) {
  if (was === now) return now;
  return <>{was ? <del data-diff="removed">{was}</del> : null}{was && now ? " " : null}{now ? <ins data-diff="added">{now}</ins> : null}</>;
}
/** The words round the title stay as the sheet has them. */
function titled(number: number | string, title: Words): ReactNode {
  const shown = (text: string) => captionText(tocHr.sheetTable, { n: number, title: text });
  const label = shown("\u0000").split("\u0000")[0]!;
  return <>{label}<Both was={shown(title.was).slice(label.length)} now={shown(title.now).slice(label.length)} /></>;
}

type Cite = (citation: CellCitationNode) => string | null;

/** The editor's own elements (editor-core `drawTable`), so that one look draws both sheets. */
function Grid({ node, number, change, cite }: { node: TableNode; number: number | string; change: TableChange | undefined; cite: Cite | undefined }) {
  const key = (r: number, c: number) => r * node.rows[0]!.length + c;
  const align = tableAlignment(node);
  const fills = new Map(node.cellFills?.map(cell => [key(cell.row, cell.column), cell.color]));
  const cited = (row: number, column: number, words: string | null) => {
    const own = cellCitationAt(node, row, column);
    return own && cite && <>{words && " "}<span data-atom="citation">{cite(own)}</span></>;
  };
  const spans = new Map<number, {rowSpan: number; colSpan: number} | null>();
  for (const cell of node.merges ?? []) {
    for (let r = cell.row; r < cell.row + cell.rowSpan; r++)
      for (let c = cell.column; c < cell.column + cell.columnSpan; c++) spans.set(key(r,c), null);
    spans.set(key(cell.row, cell.column), {rowSpan:cell.rowSpan, colSpan:cell.columnSpan});
  }
  return <><table data-stripes={node.stripes} data-lines={node.lineStyle}>
    <caption>{change && change.title.was !== change.title.now ? titled(number, change.title) : captionText(tocHr.sheetTable, { n: number, title: node.title?.trim() ?? "" })}</caption>
    {node.columnWidths && <colgroup>{node.columnWidths.map((width, c, all) => <col key={c} style={{ width: `${width / all.length}%` }} />)}</colgroup>}
    <tbody>{change ? change.rows.map(({ header, cells }, r) => <tr key={r}>{cells.map(({ row, column, was, now }, c) => {
      const Cell = header ? "th" : "td";
      const fill = row < 0 || column < 0 ? undefined : fills.get(key(row, column)) ?? (header ? node.headerFill : undefined);
      return <Cell key={c} scope={header ? "col" : undefined} style={{ ...(row >= 0 && column >= 0 && align(row, column)), ...(fill && { backgroundColor: fill, color: "#191917" }) }}><Both was={was} now={now} />{cited(row, column, now ?? was)}</Cell>;
    })}</tr>) : node.rows.map((row,r) => <tr key={r}>{row.map((value,c) => {
      const span = spans.get(key(r,c));
      if (span === null) return null;
      const header = r === 0 && node.header;
      const Cell = header ? "th" : "td";
      const fill = fills.get(key(r,c)) ?? (header ? node.headerFill : undefined);
      return <Cell key={c} {...span} scope={header ? "col" : undefined} style={{ ...align(r, c), ...(fill && { backgroundColor: fill, color: "#191917" }) }}>{value}{cited(r, c, value)}</Cell>;
    })}</tr>)}</tbody>
  </table>
  {(node.source || change?.source.was) && <p data-table-source="">{change ? <Both {...change.source} /> : node.source ? sourceLine(node.source) : null}</p>}</>;
}

export function richContent(node: DocumentNodeV4, figure: number | string, children: ReactNode[], table?: TableChange, equation?: string, cite?: Cite) {
  switch (node.type) {
    case "image": return <Suspense fallback={<span>{text.imageLabel}{figure !== 0 && ` ${figure}`}</span>}><ImageBlock node={node} number={figure} /></Suspense>;
    case "formula": return <Equation tex={node.tex} display number={equation} node={node} />;
    case "table": return <Grid node={node} number={figure} change={table} cite={cite} />;
    case "pageBreak": return <hr aria-label={text.pageBreak} />;
    case "horizontalRule": return <hr data-rule="" />;
    case "codeBlock": return <><small>{node.caption ?? text.codeLabel} {node.language}</small><pre><code>{children}</code></pre></>;
    case "music": return <><small>{node.caption ?? text.musicLabel}</small><pre><code>{node.source}</code></pre></>;
    case "box": {
      let offset = 0;
      return <aside><strong>{text.boxKinds[node.kind]}</strong>{node.children.map(p => {
        const start = offset;
        offset += p.children.length;
        const indent = p.indent || undefined;
        return <p key={p.id} data-node-id={p.id} data-indent={indent} style={{
          ...(layoutCss(p.layout) as CSSProperties),
          textAlign: replayAlignment(p),
          ...(indent && { "--paragraph-step": indent, "--indent-step-cm": INDENT_STEP_CM }),
        }}>{children.slice(start, offset)}</p>;
      })}</aside>;
    }
    default: return null;
  }
}

export const richClass = (node: DocumentNodeV4) => (node.type === "table" ? styles.table : styles.block);
