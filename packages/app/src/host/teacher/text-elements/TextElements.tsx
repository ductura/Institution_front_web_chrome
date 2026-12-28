"use client";

import type { ReactNode } from "react";

import { blockRuns } from "@/components/shell/manuscript-blocks";
import type { TextRange } from "@/components/teacher/comment-place";
import commentStyles from "@/components/teacher/LiveWorkView.module.css";
import type { Block, Elements, Piece } from "./model";
import { textElementsMessages as text } from "./messages.hr";
import { v4ViewMessages } from "../../shared/work-paper/messages.hr";
import styles from "./TextElements.module.css";

// Comment offsets count UTF-16 text only. Each label keeps its link and consumes no offsets.
// Ranges are sorted by start. Clip overlaps so that each character appears exactly once.
function highlighted(value: string, offset: number, marks: readonly TextRange[]): ReactNode {
  if (!marks.length) return value;
  const parts: ReactNode[] = [];
  let cursor = 0;
  for (const mark of marks) {
    const start = Math.max(cursor, mark.start - offset);
    const end = Math.min(value.length, mark.end - offset);
    if (start >= end) continue;
    if (cursor < start) parts.push(value.slice(cursor, start));
    parts.push(<mark key={start} className={commentStyles.mark}>{value.slice(start, end)}</mark>);
    cursor = end;
  }
  if (cursor < value.length) parts.push(value.slice(cursor));
  return parts;
}

function piece(p: Piece, i: number, offset: number, marks: readonly TextRange[]): ReactNode {
  switch (p.kind) {
    case "text": {
      let content = highlighted(p.text, offset, marks);
      if (p.marks.includes("italic")) content = <em>{content}</em>;
      if (p.marks.includes("bold")) content = <strong>{content}</strong>;
      return <span key={i}>{content}</span>;
    }
    case "cite": return <span key={i} data-atom="citation" className={styles.cite} title={text.citationTitle}>{p.label}</span>;
    case "open": return <span key={i} data-atom="citation" className={styles.open} title={text.openSourceTitle}>{text.openSource}</span>;
    case "note": return <sup key={i} data-atom="footnote" id={`fn-ref-${p.number}`}><a href={`#fn-${p.number}`} aria-label={text.noteMark(p.number)}>{p.number}</a></sup>;
    case "ref": return <span key={i} data-atom="crossReference">{text.crossReference(p.heading)}</span>;
  }
}

function block(b: Block, marks: readonly TextRange[]): ReactNode {
  let offset = 0;
  const kids = b.pieces.map((p, i) => {
    const child = piece(p, i, offset, marks);
    if (p.kind === "text") offset += p.text.length;
    return child;
  });
  if (b.type === "heading") {
    const H = b.level === 1 ? "h2" : b.level === 2 ? "h3" : "h4";
    return <H key={b.id} data-node-id={b.id}>{kids}</H>;
  }
  if (b.type === "bulletItem") return <li key={b.id} data-node-id={b.id}>{kids}</li>;
  return <p key={b.id} data-node-id={b.id}>{kids}</p>;
}

/** The text of a work with citation, open source place and footnotes drawn; read-only. */
export function TextElementsView({ elements, marks = [] }: { elements: Elements; marks?: readonly TextRange[] }) {
  const ranges = new Map<string, TextRange[]>();
  for (const mark of marks) {
    const group = ranges.get(mark.nodeId);
    if (group) group.push(mark);
    else ranges.set(mark.nodeId, [mark]);
  }
  for (const group of ranges.values()) group.sort((a, b) => a.start - b.start);
  const runs = blockRuns(elements.blocks.map((b) => ({ ...b, children: [] })) as never);
  const byId = new Map(elements.blocks.map((b) => [b.id, b]));
  const draw = (id: string) => block(byId.get(id)!, ranges.get(id) ?? []);
  return (
    <>
      {runs.map((run) =>
        run.kind === "list" ? <ul key={run.items[0]!.id}>{run.items.map((n) => draw(n.id))}</ul>
          : run.kind === "quote" ? <blockquote key={run.items[0]!.id}>{run.items.map((n) => draw(n.id))}</blockquote>
          : draw(run.node.id))}
      {elements.notes.length > 0 && (
        <div className={styles.notes} role="doc-endnotes" aria-label={text.notesLabel}>
          {elements.notes.map((n) => (
            <p key={n.number} id={`fn-${n.number}`}><sup>{n.number}</sup> {n.text}{" "}
              <a href={`#fn-ref-${n.number}`} aria-label={text.noteBack(n.number)}>↩</a></p>
          ))}
        </div>
      )}
      {elements.literature !== undefined && elements.literature.length > 0 && (
        <div className={`${styles.notes} ${styles.literature}`} role="doc-bibliography" aria-label={v4ViewMessages.literatureTitle}>
          <p>{v4ViewMessages.literatureTitle}</p>
          {elements.literature.map((entry, i) => <p key={i}>{entry}</p>)}
        </div>
      )}
    </>
  );
}
