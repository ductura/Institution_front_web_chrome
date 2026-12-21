"use client";

import type { KeyboardEvent, ReactNode } from "react";

import type { Highlight } from "./comparison";
import { Equation, markedRun, richContent, richClass } from "./RichSheet";
import { atomLabel, replayRichBlock, type ParagraphEdit } from "@/components/replay/replay-view";
import replayStyles from "@/components/replay/ReplayView.module.css";
import type { DocumentNodeV3 } from "@/domain/document";

import { blockPieces, type Origin, type SheetPiece } from "./sheet";
import styles from "./Replay.module.css";

type Focus = "on" | "dim" | "off";

type Shown = Exclude<SheetPiece, { kind: "caret" }>;

// Pasted text inside a run of typing is outlined only when the shown change is itself the paste; otherwise it keeps its wash.
// The colours are the replay prototype's: a warm wash for pasted text, a red strike for what was taken out, typed text plain.
const pieceClass = (p: Shown, pasteNow: boolean, replacement: boolean): string | undefined => {
  if (p.kind === "removed") return styles.gone;
  if (p.kind === "inserted" && (!p.pasted || pasteNow)) return p.pasted ? `${styles.pasted} ${styles.pasteNow}` : replacement ? styles.replaced : styles.typed;
  return p.pasted ? styles.pasted : undefined;
};
const pieceTag = (p: Shown, pasteNow: boolean) =>
  p.kind === "removed" ? "del" : p.kind === "inserted" && (!p.pasted || pasteNow) ? "ins" : p.pasted ? "mark" : "span";

/**
 * One paragraph of the replayed sheet (ED-REPRODUKCIJA-VIDEO B): what the shown change took out is struck through, what it
 * put in is marked, the caret stands after it, and text still there from a paste or a drop keeps a warm wash.
 */
export function SheetBlock({ highlights, node, figure = 0, numberLabel, focus, edit, origins, pasteNow, sources, noteNumbers, onOpen, openHint }: {
  highlights?: Highlight[] | undefined;
  figure?: number; numberLabel?: string | null; node: DocumentNodeV3; focus: Focus; edit: ParagraphEdit | null; origins: readonly Origin[] | null; pasteNow: boolean; sources: readonly unknown[];
  /** A click or Enter on the paragraph opens its changes (REP-5); the paragraph is then a stop of the keyboard. */
  onOpen?: (id: string) => void; openHint?: string;
  /** When given, a footnote is a raised number in the text (its words stand at the foot of the sheet), by child index. */
  noteNumbers?: ReadonlyMap<number, number>;
}) {
  const rich = replayRichBlock(node);
  const inline = rich?.type === "box" ? rich.children.flatMap(p => p.children)
    : rich && "children" in rich ? rich.children : undefined;
  const all = blockPieces(node.children.map((child) => (child.type === "text" ? child.text : null)), edit, origins);
  const replacement = all.some((parts) => parts?.some((part) => part.kind === "removed"));
  // Offsets span all marked runs in this block. Decorations and struck
  // deletions are not part of the current document's text.
  let offset = 0;
  let cursor = 0;
  const highlight = (text: string): ReactNode => {
    if (!highlights) return text;
    const from = offset;
    offset += text.length;
    const parts: ReactNode[] = [];
    let start = 0;
    while (cursor < highlights.length) {
      const range = highlights[cursor]!;
      if (range.from >= offset) break;
      const a = Math.max(0, range.from - from);
      const b = Math.min(text.length, range.to - from);
      if (a > start) parts.push(text.slice(start, a));
      parts.push(<span key={cursor} data-diff={range.kind}>{text.slice(a, b)}</span>);
      start = b;
      if (range.to > offset) break;
      cursor++;
    }
    parts.push(text.slice(start));
    return parts;
  };
  const children = node.children.map((child, i) => {
    const original = inline?.[i];
    if (original?.type === "inlineFormula") return <span key={i} data-atom="inlineFormula"><Equation tex={original.tex} /></span>;
    const number = child.type === "footnote" ? noteNumbers?.get(i) : undefined;
    if (number !== undefined) return <sup key={i} data-atom="footnote" className={styles.noteRef}>{number}</sup>;
    // A citation, a footnote or a cross reference (v3) is shown, never left out (INT-23).
    if (child.type !== "text") return <span key={i} data-atom={child.type}>{atomLabel(child, sources)}</span>;
    const wrap = (inner: ReactNode): ReactNode => {
      let out = original?.type === "text" ? markedRun(original.marks, inner) : inner;
      if (child.marks.includes("italic")) out = <em>{out}</em>;
      if (child.marks.includes("bold")) out = <strong>{out}</strong>;
      return out;
    };
    return (
      <span key={i}>{(all[i] ?? []).map((p, k) => {
        if (p.kind === "caret") return <span key={k} aria-hidden="true" className={styles.caret} />;
        const Tag = pieceTag(p, pasteNow);
        return <Tag key={k} data-replay-text={p.kind === "removed" ? undefined : ""} className={pieceClass(p, pasteNow, replacement)} data-origin={p.pasted ? "pasted" : undefined}>{wrap(p.kind === "removed" ? p.text : highlight(p.text))}</Tag>;
      })}</span>
    );
  });
  const props = { "data-node-id": node.id, className: focus === "on" ? replayStyles.focus : focus === "dim" ? replayStyles.dim : undefined,
    "data-focus": focus === "off" ? undefined : focus,
    ...(onOpen === undefined ? {} : {
      tabIndex: 0, title: openHint, "data-open-paragraph": "",
      onClick: () => {
        // A selection made with the mouse is not a click on the paragraph.
        if (window.getSelection()?.toString() === "") onOpen(node.id);
      },
      onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
        if (e.key === "Enter" && e.target === e.currentTarget) { e.preventDefault(); e.stopPropagation(); onOpen(node.id); }
      },
    }) };
  const content = rich && richContent(rich, figure, children);
  if (content) return <div {...props} className={[props.className, richClass].filter(Boolean).join(" ")} data-rich={rich?.type}>{content}</div>;
  if (numberLabel) return <p {...props} {...listLevelOf(node)}><span data-atom="list-label">{numberLabel} </span>{children}</p>;
  if (node.type === "paragraph" || node.type === "quote") return <p {...props}>{children}</p>;
  if (node.type === "bulletItem") return <li {...props} {...listLevelOf(node)}>{children}</li>;
  // The page has its own h1, so the work's levels 1 to 3 are h2 to h4.
  const H = node.level === 1 ? "h2" : node.level === 2 ? "h3" : "h4";
  return <H {...props}>{children}</H>;
}

/** A v5 list item's level (ED-OGL-POPISI) as an indent; an item without one (v1 to v4) is left as it was. */
function listLevelOf(node: object): { "data-level"?: number; style?: { marginInlineStart: string } } {
  const level = (node as { level?: unknown }).level;
  return level === 1 || level === 2 ? { "data-level": level, style: { marginInlineStart: `${level * 1.5}em` } } : {};
}
