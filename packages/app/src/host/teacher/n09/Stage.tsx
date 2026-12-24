"use client";

// The sheet of the replay: the writing as it stood at the change shown, in the editor's own page (moved out of ReplayPage, REP-1).
import { Fragment, useMemo, useRef, type CSSProperties, type ReactNode, type Ref } from "react";

import type { Highlight } from "./comparison";
import { blockRuns } from "@/components/shell/manuscript-blocks";
import SheetFrame from "@/components/shell/SheetFrame";
import manuscript from "@/components/editor/layout-prefs/StudentManuscript.module.css";
import "@/components/editor/experience/work-experience.css";
// The phone's sheet is set in the editor's Newsreader, by that name.
import "../../submitted/uzor/fontovi.css";
import type { PageFormat } from "@/components/editor/pages/page-format";
import { orderedListNumbers } from "../../../../../editor-core/src/lists/numbering";
import { replayCover, replayRichBlock, type ParagraphEdit } from "@/components/replay/replay-view";
import { deriveChapters, type DocumentNode, type DocumentNodeV3, type VersionedDocument } from "@/domain/document";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { PageBand } from "../../editor/paged/PageBand";
import { pageFormatOf } from "../../editor/page-format/page-format-of";
import { DEFAULT_PROFILE_ID, profileById } from "../../editor/rules/profiles";
import { n09Messages as m } from "./messages.hr";
import { usePages } from "./pages";
import type { Origin } from "./sheet";
import { SheetBlock } from "./SheetBlock";
import paper from "./Paper.module.css";
import styles from "./Replay.module.css";
import stageStyles from "./Stage.module.css";

const t = messagesHr.replay;
/** The page the editor draws for a work whose faculty's rules are not known. */
const DEFAULT_FORMAT = pageFormatOf(profileById(DEFAULT_PROFILE_ID));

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
      <div className={`${styles.sheetCol} ${manuscript.frame}`}>
        {folio != null && (
          <p className={stageStyles.folio}>
            <span>{folio.kind}</span>
            <span className={stageStyles.rule} aria-hidden="true" />
            <span className={stageStyles.folioTitle}>{folio.title}</span>
          </p>
        )}
        <div className={stageStyles.pagewrap} data-work-scroll="">{children}</div>
      </div>
    </div>
  );
}
export function Text({ caption, hidden, highlights, onChange, nodes, touched, edits, origins, pasteNow, sources, notesAtFoot = false, onOpenParagraph, openHint, omitted, format = DEFAULT_FORMAT, whole = false, zoom = 1, playing = false, onPaged }: {
  /** The faculty's page rules; without them the editor's own default. */
  format?: PageFormat;
  /** One long sheet, not cut into pages (the comparison). */
  whole?: boolean;
  /** The reader's text size (`--tz` of the stage). */
  zoom?: number;
  playing?: boolean;
  /** The page cuts moved the text on the sheet. */
  onPaged?: () => void;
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
  // The same numbers the editor draws before the headings (its `numberedHeadings`), from the one chapter projection.
  const chapters = useMemo(() => new Map(deriveChapters({ schemaVersion: 1, nodes } as unknown as VersionedDocument).chapters.map((c) => [String(c.blockId), c.number])), [nodes]);
  const bodyRef = useRef<HTMLDivElement>(null);
  const { cuts, end } = usePages(bodyRef, { format, whole, zoom, playing, drawn: [nodes, JSON.stringify([...edits]), omitted, highlights], onPaged });
  let figure = 0;
  const block = (node: DocumentNodeV3, gapAs: "div" | "li" = "div") => {
    const figureNumber = replayRichBlock(node)?.type === "image" ? ++figure : 0;
    if (omitted?.has(node.id)) return null;
    const [before] = (cuts.get(node.id) ?? []).filter((cut) => cut.at === 0);
    const sheetBlock = <SheetBlock chapter={chapters.get(node.id)} align={format.numberPosition} cuts={cuts.get(node.id)?.filter((cut) => cut.at > 0)} highlights={highlights?.get(node.id)} onChange={onChange} key={node.id} numberLabel={labels.get(node.id) ?? null} figure={figureNumber} node={node} sources={sources} edit={edits.get(node.id) ?? null} origins={origins.get(node.id) ?? null} pasteNow={pasteNow}
      focus={touched.has(node.id) ? "on" : "off"}
      {...(onOpenParagraph === undefined ? {} : { onOpen: onOpenParagraph, ...(openHint === undefined ? {} : { openHint: openHint(node.id) }) })}
      {...(notesAtFoot ? { noteNumbers: numbers.get(node.id) ?? new Map<number, number>() } : {})} />;
    return before === undefined ? sheetBlock
      : <Fragment key={node.id}><PageBand as={gapAs} align={format.numberPosition} label={String(before.label ?? "")} fill={before.fill} />{sheetBlock}</Fragment>;
  };
  const footNotes = notes.filter((note) => !omitted?.has(note.block));
  return (
    // The theme switch stands above the replay, not on the sheet (Daniel 10. 12.).
    <SheetFrame showThemeSwitch={false} className={`${manuscript.paper} ${paper.page}`}>
      <div className={`manuscript ${styles.sheet} ${paper.text}`} role="document" aria-label={t.sheetLabel}>
        {caption !== undefined && <div className={styles.caption} data-caption="">{caption}</div>}
        {hidden !== undefined && <p className="visually-hidden">{hidden}</p>}
        {cover && <header data-cover="">{[cover.study, cover.place, cover.date].filter(Boolean).map((field, i) => <p key={i}>{field}</p>)}</header>}
        {/* blockRuns reads only the block types, which v3 shares with v1. */}
        <div className={`${paper.body} ${manuscript.writing}`} ref={bodyRef}>
          {blockRuns([...nodes] as DocumentNode[]).map((run) => run.kind === "list" ? <ul className={paper.list} key={run.items[0]!.id}>{run.items.map((node) => block(node, "li"))}</ul>
            : run.kind === "quote" ? <blockquote key={run.items[0]!.id}>{run.items.map((node) => block(node))}</blockquote> : block(run.node))}
        </div>
        {footNotes.length > 0 && (
          <div className={paper.footNotes} role="group" aria-label={m.footNotesLabel} data-sheet-footnotes="" style={end ? { marginTop: end.fill } : undefined}>
            {footNotes.map((note) => <p key={note.number}><sup>{note.number}</sup> {note.text}</p>)}
          </div>
        )}
        {end && <PageBand end align={format.numberPosition} label={String(end.label ?? "")} fill={footNotes.length > 0 ? 0 : end.fill} />}
      </div>
    </SheetFrame>
  );
}
