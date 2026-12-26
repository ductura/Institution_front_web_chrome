"use client";

import { lazy, Suspense, type ReactNode } from "react";
import type { DocumentNodeV4, TextNodeV4, TableNode } from "@/domain/document/schema";
import { sourceLine } from "../../../../../editor-core/src/document/source-line";
import { captionText } from "../../editor/toc/caption-text";
import { tocHr } from "../../editor/toc/messages.hr";
import { v4ViewMessages as text } from "./messages.hr";
import "../../editor/table/table-sheet.css";
import styles from "./RichSheet.module.css";

const Formula = lazy(async () => ({ default: (await import("./Formula")).Formula }));
const ImageBlock = lazy(() => import("./V4Image"));

export function Equation({ tex, display = false }: { tex: string; display?: boolean }) {
  return <Suspense fallback={<code>{tex}</code>}><Formula tex={tex} display={display} /></Suspense>;
}

// Apply the original styling within each insertion or paste, preserving the replay's caret.
export function markedRun(marks: TextNodeV4["marks"], content: ReactNode) {
  let out = content;
  for (const mark of marks) {
    if (mark === "underline") out = <u>{out}</u>;
    if (mark === "strike") out = <s>{out}</s>;
    if (mark === "sub") out = <sub>{out}</sub>;
    if (mark === "sup") out = <sup>{out}</sup>;
    if (typeof mark === "object" && mark.type === "lang") out = <span lang={mark.lang}>{out}</span>;
    if (typeof mark === "object" && mark.type === "highlight") out = <mark style={{ backgroundColor: mark.color, color: "#191917" }}>{out}</mark>;
  }
  return out;
}

/** The editor's own elements (editor-core `drawTable`), so that one look draws both sheets. */
function Grid({ node, number }: { node: TableNode; number: number }) {
  const key = (r: number, c: number) => r * node.rows[0]!.length + c;
  const fills = new Map(node.cellFills?.map(cell => [key(cell.row, cell.column), cell.color]));
  const spans = new Map<number, {rowSpan: number; colSpan: number} | null>();
  for (const cell of node.merges ?? []) {
    for (let r = cell.row; r < cell.row + cell.rowSpan; r++)
      for (let c = cell.column; c < cell.column + cell.columnSpan; c++) spans.set(key(r,c), null);
    spans.set(key(cell.row, cell.column), {rowSpan:cell.rowSpan, colSpan:cell.columnSpan});
  }
  return <><table data-stripes={node.stripes}>
    <caption>{captionText(tocHr.sheetTable, { n: number, title: node.title?.trim() ?? "" })}</caption>
    {node.columnWidths && <colgroup>{node.columnWidths.map((width, c, all) => <col key={c} style={{ width: `${width / all.length}%` }} />)}</colgroup>}
    <tbody>{node.rows.map((row,r) => <tr key={r}>{row.map((value,c) => {
      const span = spans.get(key(r,c));
      if (span === null) return null;
      const header = r === 0 && node.header;
      const Cell = header ? "th" : "td";
      const fill = fills.get(key(r,c)) ?? (header ? node.headerFill : undefined);
      return <Cell key={c} {...span} scope={header ? "col" : undefined} style={fill ? {backgroundColor:fill,color:"#191917"} : undefined}>{value}</Cell>;
    })}</tr>)}</tbody>
  </table>
  {node.source && <p data-table-source="">{sourceLine(node.source)}</p>}</>;
}

export function richContent(node: DocumentNodeV4, figure: number, children: ReactNode[]) {
  switch (node.type) {
    case "image": return <Suspense fallback={<span>{text.imageLabel}{figure > 0 && ` ${figure}`}</span>}><ImageBlock node={node} number={figure} /></Suspense>;
    case "formula": return <Equation tex={node.tex} display />;
    case "table": return <Grid node={node} number={figure} />;
    case "pageBreak": return <hr aria-label={text.pageBreak} />;
    case "codeBlock": return <><small>{node.caption ?? text.codeLabel} {node.language}</small><pre><code>{children}</code></pre></>;
    case "box": {
      let offset = 0;
      return <aside><strong>{text.boxKinds[node.kind]}</strong>{node.children.map(p => {
        const start = offset;
        offset += p.children.length;
        return <p key={p.id} data-node-id={p.id}>{children.slice(start, offset)}</p>;
      })}</aside>;
    }
    default: return null;
  }
}

export const richClass = (node: DocumentNodeV4) => (node.type === "table" ? styles.table : styles.block);
