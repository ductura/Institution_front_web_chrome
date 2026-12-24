"use client";

// The sheet of the replay: the writing as it stood at the change shown, in the editor's own page (moved out of ReplayPage, REP-1).
import type { CSSProperties, ReactNode, Ref } from "react";

import type { Highlight } from "./comparison";
import { blockRuns } from "@/components/shell/manuscript-blocks";
import SheetFrame from "@/components/shell/SheetFrame";
import replayStyles from "@/components/replay/ReplayView.module.css";
import { orderedListNumbers } from "../../../../../editor-core/src/lists/numbering";
import { replayCover, replayRichBlock, type ParagraphEdit } from "@/components/replay/replay-view";
import type { DocumentNode, DocumentNodeV3 } from "@/domain/document";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { n09Messages as m } from "./messages.hr";
import type { Origin } from "./sheet";
import { SheetBlock } from "./SheetBlock";
import styles from "./Replay.module.css";
import stageStyles from "./Stage.module.css";

const t = messagesHr.replay;

/** The scrolling region the sheet stands in; the page follows the writing inside it. */
export function Stage({ stageRef, folio, children, style }: {
  stageRef: Ref<HTMLDivElement>;
  /** The text size (`--tz`) goes here, on the sheet's region only, so the panel's own text is not scaled (REP-5). */
  style?: CSSProperties;
  /** The folio line above the sheet, "kind ── title"; shown only when the work's data is there. */
  folio?: { kind: string; title: string } | null; children: ReactNode;
}) {
  return (
    <div className={`${styles.stage} ${stageStyles.stage}`} ref={stageRef} style={style}>
      <div className={styles.sheetCol}>
        {folio != null && (
          <p className={stageStyles.folio}>
            <span>{folio.kind}</span>
            <span className={stageStyles.rule} aria-hidden="true" />
            <span className={stageStyles.folioTitle}>{folio.title}</span>
          </p>
        )}
        <div className={stageStyles.pagewrap}>{children}</div>
      </div>
    </div>
  );
}
export function Text({ caption, hidden, highlights, onChange, nodes, touched, edits, origins, pasteNow, sources, notesAtFoot = false, onOpenParagraph, openHint, omitted }: {
  /** A click or Enter on a paragraph opens its changes (REP-5); `openHint` says what that does, with the paragraph's number. */
  /** In the comparison, the line at the head of the page that says which page it is ("Predana verzija 2", "Sada, promjena 54"). */
  caption?: string;
  /** What a screen reader is told about the two pages; not drawn. */
  hidden?: string;
  highlights?: ReadonlyMap<string, Highlight[]> | undefined;
  /** A difference shows the number of its change; the number moves the replay to it. */
  onChange?: (change: number) => void;
  onOpenParagraph?: (id: string) => void; openHint?: (id: string) => string;
  nodes: readonly DocumentNodeV3[]; touched: ReadonlySet<string>; edits: ReadonlyMap<string, ParagraphEdit>;
  origins: ReadonlyMap<string, readonly Origin[] | null>; pasteNow: boolean; sources: readonly unknown[];
  /** Footnotes as on the editor's sheet: a raised number in the text and the note's words at the foot of the sheet. */
  notesAtFoot?: boolean;
  /** Blocks left off the sheet. The rest keeps the numbers it has in the whole work. */
  omitted?: ReadonlySet<string> | undefined;
}) {
  // Numbered once, in document order, so the number in the text and the one at the foot are the same.
  const numbers = new Map<string, Map<number, number>>();
  const notes: { number: number; text: string; block: string }[] = [];
  if (notesAtFoot) {
    for (const node of nodes) {
      node.children.forEach((child, i) => {
        if (child.type !== "footnote") return;
        const number = notes.length + 1;
        notes.push({ number, text: child.text, block: node.id });
        numbers.set(node.id, (numbers.get(node.id) ?? new Map<number, number>()).set(i, number));
      });
    }
  }
  // As in the replay prototype, no paragraph steps back; the touched one is marked for assistive technology only.
  const cover = replayCover(nodes);
  // ED-OGL-POPISI: per level; only a v5 list item carries a level, so v1 to v4 number exactly as before.
  const ordered = orderedListNumbers(nodes.map(node => replayRichBlock(node) ?? node), { levels: true });
  const labels = new Map(nodes.map((node, i) => [node.id, ordered[i] ?? null]));
  let figure = 0;
  const block = (node: DocumentNodeV3) => {
    const figureNumber = replayRichBlock(node)?.type === "image" ? ++figure : 0;
    if (omitted?.has(node.id)) return null;
    return <SheetBlock highlights={highlights?.get(node.id)} onChange={onChange} key={node.id} numberLabel={labels.get(node.id) ?? null} figure={figureNumber} node={node} sources={sources} edit={edits.get(node.id) ?? null} origins={origins.get(node.id) ?? null} pasteNow={pasteNow}
      focus={touched.has(node.id) ? "on" : "off"}
      {...(onOpenParagraph === undefined ? {} : { onOpen: onOpenParagraph, ...(openHint === undefined ? {} : { openHint: openHint(node.id) }) })}
      {...(notesAtFoot ? { noteNumbers: numbers.get(node.id) ?? new Map<number, number>() } : {})} />;
  };
  const footNotes = notes.filter((note) => !omitted?.has(note.block));
  return (
    // The theme switch stands above the replay, not on the sheet (Daniel 10. 12.).
    <SheetFrame showThemeSwitch={false}>
      <div className={`manuscript ${replayStyles.text} ${styles.sheet}${notesAtFoot ? ` ${styles.sheetNotes}` : ""}`} role="document" aria-label={t.sheetLabel}>
        {caption !== undefined && <div className={styles.caption} data-caption="">{caption}</div>}
        {hidden !== undefined && <p className="visually-hidden">{hidden}</p>}
        {cover && <header data-cover="">{[cover.study, cover.place, cover.date].filter(Boolean).map((field, i) => <p key={i}>{field}</p>)}</header>}
        {/* blockRuns reads only the block types, which v3 shares with v1. */}
        {((blocks: ReactNode) => (notesAtFoot ? <div className={styles.sheetBody}>{blocks}</div> : blocks))(
          blockRuns([...nodes] as DocumentNode[]).map((run) => run.kind === "list" ? <ul key={run.items[0]!.id}>{run.items.map(block)}</ul>
            : run.kind === "quote" ? <blockquote key={run.items[0]!.id}>{run.items.map(block)}</blockquote> : block(run.node)))}
        {footNotes.length > 0 && (
          <div className={styles.footNotes} role="group" aria-label={m.footNotesLabel} data-sheet-footnotes="">
            {footNotes.map((note) => <p key={note.number}><sup>{note.number}</sup> {note.text}</p>)}
          </div>
        )}
      </div>
    </SheetFrame>
  );
}
