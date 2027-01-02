"use client";

import { Fragment, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";

import { layoutCss } from "../../../../../editor-core/src/document/document/layout-css";
import type { ParagraphLayoutValue } from "../../../../../editor-core/src/document/document/layout-v5";
import { INDENT_STEP_CM } from "../../../../../editor-core/src/lists/indent-step";
import { cssSign, definitionStyle, itemMarker, listLevelOf } from "../../../../../editor-core/src/lists/numbering";
import type { BlockChange } from "./block-changes";
import type { Highlight } from "./comparison";
import { PageBand } from "../../editor/paged/PageBand";
import type { PageCut } from "./pages";
import { v4ViewMessages as m } from "./messages.hr";
import { Equation, markedRun, richContent, richClass } from "./RichSheet";
import { atomLabel, replayAlignment, replayRichBlock, type ParagraphEdit } from "@/components/replay/replay-view";
import replayStyles from "@/components/replay/ReplayView.module.css";
import type { DocumentNodeV3, DocumentNodeV4 } from "@/domain/document";
import { FIELD_LABELS } from "@/domain/document/fields";

import paper from "./Paper.module.css";
import type { TableChange } from "./table-changes";
import { apartPieces, blockPieces, WORD, type Origin, type SheetPiece } from "./pieces";

/** The classes of what only the replay draws on the sheet, from its own stylesheet, and the words of its numbers. */
export type SheetLook = Partial<Record<"caption" | "typed" | "replaced" | "pasted" | "gone" | "caret" | "changeNo", string>> & {
  readonly jumpToChange?: (change: number) => string;
  readonly omissionLabel?: string;
  readonly importLabel?: { readonly start: string; readonly end: string };
  /** A short line under one block (TEH-51). */
  readonly blockNote?: (node: DocumentNodeV3) => string | undefined;
};
const NO_LOOK: SheetLook = {};

function inlineContent(rich: DocumentNodeV4 | undefined) {
  return rich?.type === "box" ? rich.children.flatMap(p => p.children)
    : rich && "children" in rich ? rich.children : undefined;
}

export function hasImportedText(node: DocumentNodeV3): boolean {
  return inlineContent(replayRichBlock(node))?.some(child => child.type === "text" && child.marks.includes("imported")) ?? false;
}

type Focus = "on" | "dim" | "off";

const NO_CUTS: readonly PageCut[] = [];
const NO_TEXT: DocumentNodeV3["children"] = [{ type: "text", text: "", marks: [] }];

type Shown = Exclude<SheetPiece, { kind: "caret" }>;

// Pasted text inside a run of typing is an insertion only when the shown change is itself the paste; otherwise it keeps its wash.
// Each kind has its own wash (the replay's stylesheet), the same colour as its icon in the list; what was taken out is struck through.
const pieceClass = (styles: SheetLook, p: Shown, pasteNow: boolean, replacement: boolean): string | undefined => {
  if (p.kind === "removed") return styles.gone;
  // A paste into a word marks that whole word as the paste, the letters already there included.
  if (p.kind === "inserted" && (!p.pasted || pasteNow)) return pasteNow ? styles.pasted : replacement ? styles.replaced : styles.typed;
  return p.pasted ? styles.pasted : undefined;
};
const pieceTag = (p: Shown, pasteNow: boolean) =>
  p.kind === "removed" ? "del" : p.kind === "inserted" && (!p.pasted || pasteNow) ? "ins" : p.pasted ? "mark" : "span";

/**
 * One paragraph of the sheet (ED-REPRODUKCIJA-VIDEO B): what the shown change took out is struck through, what it
 * put in is marked, the caret stands after it, and text still there from a paste or a drop keeps a warm wash.
 */
export function SheetBlock({ commented, highlights, atoms, change, table, onChange, node, figure = 0, equation, numberLabel, focus, edit, origins, pasteNow, sources, noteNumbers, onOpen, openHint, chapter, cuts = NO_CUTS, align, look = NO_LOOK }: {
  /** Ranges of the text that carry a comment, in order and apart, marked as in the editor. */
  commented?: readonly { from: number; to: number }[] | undefined;
  highlights?: (Highlight & { atomBoundary?: number })[] | undefined; onChange?: ((change: number) => void) | undefined;
  /** Which children without text (a citation, a footnote, a formula) were added or removed, by their place. */
  atoms?: ReadonlyMap<number, Highlight["kind"]> | undefined;
  /** The whole block was added, removed or changed in something other than its words. */
  change?: BlockChange | undefined;
  /** Both versions of a changed table's cells. */
  table?: TableChange | undefined;
  /** The number of a table or a figure among its kind; 0 for one the work no longer has. */
  figure?: number | string; equation?: string | undefined; numberLabel?: string | null; node: DocumentNodeV3; focus: Focus; edit: ParagraphEdit | null; origins: readonly Origin[] | null; pasteNow: boolean; sources: readonly unknown[];
  /** A click or Enter on the paragraph opens its changes (REP-5); the paragraph is then a stop of the keyboard. */
  onOpen?: (id: string) => void; openHint?: string;
  /** When given, a footnote is a raised number in the text (its words stand at the foot of the sheet), by child index. */
  noteNumbers?: ReadonlyMap<number, number>;
  /** A heading's number, drawn before it as on the editor's sheet. */
  chapter?: string | undefined;
  /** Where a page ends between two lines of this paragraph, by its drawn characters (pages.ts `drawnText`). */
  cuts?: readonly PageCut[]; align?: "center" | "right"; look?: SheetLook | undefined;
}) {
  const rich = replayRichBlock(node);
  const inline = inlineContent(rich);
  // A paragraph emptied by the shown change has no text left to carry what was taken out, so an empty one stands in for it.
  const texts = node.children.length === 0 && edit !== null ? NO_TEXT : node.children;
  const all = blockPieces(texts.map((child) => (child.type === "text" ? child.text : null)), edit, origins);
  const apart = apartPieces(all);
  const replacement = all.some((parts) => parts?.some((part) => part.kind === "removed"));
  // Offsets span all marked runs in this block. Decorations and struck
  // deletions are not part of the current document's text.
  let offset = 0;
  let cursor = 0;
  let struck = false;
  const omission = (key: number) => <span key={key} data-omission="" role="img" aria-label={look.omissionLabel} />;
  const atAtom = (boundary: number) => {
    const range = highlights?.[cursor];
    if (look.omissionLabel !== undefined && range?.atomBoundary === boundary && range.kind === "removed" && range.from === range.to)
      return omission(cursor++);
    return null;
  };
  const marked = (text: string, from: number): ReactNode => {
    const parts: ReactNode[] = [];
    let done = 0;
    for (const range of commented ?? []) {
      const a = Math.max(done, range.from - from);
      const b = Math.min(text.length, range.to - from);
      if (a >= b) continue;
      parts.push(text.slice(done, a), <span key={range.from} className="comment-mark">{text.slice(a, b)}</span>);
      done = b;
    }
    return done === 0 ? text : [...parts, text.slice(done)];
  };
  const highlight = (text: string, inPiece: boolean): ReactNode => {
    const from = offset;
    offset += text.length;
    if (!highlights) return marked(text, from);
    const parts: ReactNode[] = [];
    let start = 0;
    while (cursor < highlights.length) {
      const range = highlights[cursor]!;
      if (range.atomBoundary !== undefined) break;
      // An empty range marks a place, also the one right after the last character.
      const omitted = look.omissionLabel !== undefined && range.kind === "removed" && range.from === range.to;
      if (range.from >= offset && !(omitted && range.from === offset)) break;
      const a = Math.max(0, range.from - from);
      const b = Math.min(text.length, range.to - from);
      if (a > start) parts.push(text.slice(start, a));
      if (omitted) {
        // Give the marker a name without adding a text node to pagination or selection offsets.
        parts.push(omission(cursor));
        start = a;
        cursor++;
        continue;
      }
      // The number stands once, after the last piece of its change; it is drawn by the stylesheet and is no text of the work.
      const no = range.to <= offset && range.change !== undefined && highlights[cursor + 1]?.change !== range.change ? range.change : undefined;
      // Inside the shown change the piece itself is already the inserted text.
      const Mark = inPiece ? "span" : range.kind === "added" ? "ins" : "del";
      // A new word right after the removed one is set apart, as in the replay itself (`apartPieces`).
      const apart = struck && range.kind === "added" && highlights[cursor - 1]?.to === range.from && range.from >= from && WORD.test(text[a]!);
      struck = range.kind === "removed" && WORD.test(text[b - 1] ?? "");
      parts.push(<Fragment key={cursor}><Mark data-diff={range.kind} data-by={range.tone} data-apart={apart ? "" : undefined}>{text.slice(a, b)}</Mark>{no !== undefined && onChange !== undefined && (
        <button type="button" className={look.changeNo} data-n={no} aria-label={look.jumpToChange?.(no)}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") e.stopPropagation(); }}
          onClick={(e) => { e.stopPropagation(); onChange(no); }} />
      )}</Fragment>);
      start = b;
      if (range.to > offset) break;
      cursor++;
    }
    parts.push(text.slice(start));
    return parts;
  };
  // A page gap stands between pieces, never inside one: what is read from a piece is the text of the work.
  let drawn = 0;
  let nextCut = 0;
  const gapBefore = (length: number): { at: number; gap: ReactNode } | null => {
    const cut = cuts[nextCut];
    if (cut === undefined || cut.at >= drawn + length) return null;
    nextCut++;
    return { at: Math.max(0, cut.at - drawn), gap: <PageBand key={"page" + cut.at} as="span" align={align} label={String(cut.label ?? "")} fill={cut.fill} /> };
  };
  const children = texts.map((child, i) => {
    const original = inline?.[i];
    if (original?.type === "inlineFormula" || original?.type === "field" || child.type !== "text") {
      const gap = gapBefore(1)?.gap;
      drawn++;
      const number = child.type === "footnote" ? noteNumbers?.get(i) : undefined;
      const mark = atoms?.get(i);
      const Mark = mark === undefined ? Fragment : mark === "added" ? "ins" : "del";
      return <Fragment key={i}>{gap}{atAtom(i)}<Mark {...(mark === undefined ? {} : { "data-diff": mark })}>{original?.type === "inlineFormula" ? <span data-atom="inlineFormula"><Equation tex={original.tex} node={original} /></span>
        // Its name, not its value: the value changes with the rest of the work, and that is no change of this paragraph.
        : original?.type === "field" ? <span data-atom="field">{FIELD_LABELS[original.field]}</span>
        : number !== undefined ? <sup data-atom="footnote" className={paper.noteRef}>{number}</sup>
        // A citation, a footnote or a cross reference (v3) is shown, never left out (INT-23).
        : child.type !== "text" && <span data-atom={child.type}>{atomLabel(child, sources)}</span>}</Mark>{i === texts.length - 1 && atAtom(i + 1)}</Fragment>;
    }
    const importLabel = original?.type === "text" && original.marks.includes("imported") ? look.importLabel : undefined;
    const wrap = (inner: ReactNode, removed: boolean): ReactNode => {
      let out = original?.type === "text" ? markedRun(original.marks, inner) : inner;
      if (child.marks.includes("italic")) out = <em>{out}</em>;
      if (child.marks.includes("bold")) out = <strong>{out}</strong>;
      // A deletion may be drawn inside the next run. Its letters do not carry that run's marks of origin.
      if (importLabel && !removed) out = <span data-imported="" data-import-start={importLabel.start} data-import-end={importLabel.end}>{out}</span>;
      return out;
    };
    return (
      <span key={i}>{(all[i] ?? []).map((p, k) => {
        if (p.kind === "caret") return <span key={k} aria-hidden="true" className={look.caret} />;
        const Tag = pieceTag(p, pasteNow);
        const part = (text: string, from: number) => <Tag key={`${k}-${from}`} data-replay-text={p.kind === "removed" ? undefined : ""} className={pieceClass(look, p, pasteNow, replacement)} data-origin={p.pasted ? "pasted" : undefined} data-apart={from === 0 && apart.has(p) ? "" : undefined}>{wrap(p.kind === "removed" ? text : highlight(text, Tag !== "span"), p.kind === "removed")}</Tag>;
        const parts: ReactNode[] = [];
        let from = 0;
        for (let gap = gapBefore(p.text.length); gap !== null; gap = gapBefore(p.text.length)) {
          if (gap.at > from) parts.push(part(p.text.slice(from, gap.at), from));
          parts.push(gap.gap);
          from = gap.at;
        }
        parts.push(part(p.text.slice(from), from));
        drawn += p.text.length;
        return parts;
      })}</span>
    );
  });
  const note = look.blockNote?.(node);
  const props = { "data-node-id": node.id, ...(note && { "data-block-note": note }), className: focus === "on" ? replayStyles.focus : focus === "dim" ? replayStyles.dim : undefined,
    "data-focus": focus === "off" ? undefined : focus,
    ...(change === undefined ? {} : { "data-diff-block": change, "data-diff-label": m.blockChange[change], "aria-description": m.blockChange[change] }),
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
  const content = rich && richContent(rich, figure, children, table, equation, (cited) => atomLabel(cited, sources));
  if (content) return <div {...props} {...(change === undefined ? {} : { role: "group", "aria-label": m.blockChange[change], "aria-description": undefined })} className={[props.className, richClass(rich!)].filter(Boolean).join(" ")} data-rich={rich?.type}>{content}</div>;
  if (numberLabel) return <p {...props} {...layoutOf(rich)} data-list-item=""><span data-atom="list-label">{numberLabel} </span>{children}</p>;
  if (node.type === "paragraph" || node.type === "quote") return <p {...props} {...layoutOf(rich)}>{children}</p>;
  if (node.type === "bulletItem") return <li {...props} {...layoutOf(rich)}>{children}</li>;
  // The editor's own heading elements, so that one rule draws both sheets. The page has its own h1, so they are read a level lower.
  const H = node.level === 1 ? "h1" : node.level === 2 ? "h2" : "h3";
  return <H {...props} {...layoutOf(rich)} aria-level={node.level + 1} data-chapter-number={chapter}>{children}</H>;
}

/** How far in, by the page: 21 cm is its width, and 49.6em of 12 pt type where the sheet has none (a phone). */
const inset = (steps: number) => ({ "--in": `calc(var(--pg-w, 49.6em) * ${(steps * INDENT_STEP_CM) / 21})` }) as CSSProperties;

/** What only a v5 block carries: the level of a list item, the alignment and the indent of a paragraph (ED-OGL-POPISI),
 * and the formatting of a text block (§2.18). Paper.module.css sets the block in by `--in`. */
function layoutOf(rich: DocumentNodeV4 | undefined): { "data-level"?: number; style?: CSSProperties } {
  const look = layoutCss((rich as { layout?: ParagraphLayoutValue } | undefined)?.layout) as CSSProperties;
  const styled = (style: CSSProperties) => (Object.keys(style).length > 0 ? { style } : {});
  if (rich?.type === "bulletItem" || rich?.type === "orderedItem") {
    const level = listLevelOf(rich.level);
    const marker = rich.type === "bulletItem" && itemMarker(rich);
    return {
      ...(level > 0 && { "data-level": level }),
      ...styled({ ...look, ...(level > 0 && inset(level)), ...(marker && { listStyleType: `"${cssSign(marker)} "` }) }),
    };
  }
  if (rich?.type !== "paragraph") return styled(look);
  const align = replayAlignment(rich);
  const defined = definitionStyle((rich as { definition?: unknown }).definition);
  return styled({ ...look, ...defined, ...(align && { textAlign: align }), ...(rich.indent && inset(rich.indent)) });
}
