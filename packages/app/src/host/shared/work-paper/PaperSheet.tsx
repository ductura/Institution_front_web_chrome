"use client";

// The sheet a work is read on, the editor's own page: the replay, the comparison and the work's history all draw this one.
// `highlights` marks what was added and removed in its text; what was removed is in `nodes` too (merge-versions.ts puts it there).
import { captionNumbers } from "../../../../../editor-core/src/editor/appendix-numbers";
import { Fragment, useMemo, useRef } from "react";

import type { Highlight } from "./comparison";
import type { MergedVersions } from "./merge-versions";
import { blockRuns } from "@/components/shell/manuscript-blocks";
import { FootnoteWords } from "@/components/editor/footnotes/FootnoteWords";
import type { FootnoteLike } from "@/domain/citation/footnote-words";
import { citationLabel } from "@/lib/document/citation-label";
import SheetFrame from "@/components/shell/SheetFrame";
import manuscript from "@/components/editor/layout-prefs/StudentManuscript.module.css";
import "@/components/editor/experience/work-experience.css";
// The phone's sheet is set in the editor's Newsreader, by that name.
import "../../submitted/uzor/fontovi.css";
import type { PageFormat } from "@/components/editor/pages/page-format";
import { equationNumbers } from "../../../../../editor-core/src/editor/equation-numbers";
import { orderedListNumbers } from "../../../../../editor-core/src/lists/numbering";
import { replayCover, replayRichBlock, type ParagraphEdit } from "@/components/replay/replay-view";
import { deriveChapters, type DocumentNode, type DocumentNodeV3, type VersionedDocument } from "@/domain/document";

import { PageBand } from "../../editor/paged/PageBand";
import { pageFormatOf } from "../../editor/page-format/page-format-of";
import { DEFAULT_PROFILE_ID, profileById } from "../../editor/rules/profiles";
import { v4ViewMessages as m } from "./messages.hr";
import { usePages } from "./pages";
import type { Origin } from "./pieces";
import { SheetBlock, type SheetLook } from "./SheetBlock";
import paper from "./Paper.module.css";
import { PastBudget, usePastBudget } from "./past-budget";

/** The page the editor draws for a work whose faculty's rules are not known. */
const DEFAULT_FORMAT = pageFormatOf(profileById(DEFAULT_PROFILE_ID));
const NONE: ReadonlySet<string> = new Set();
const NO_EDITS: ReadonlyMap<string, ParagraphEdit> = new Map();
const NO_ORIGINS: ReadonlyMap<string, null> = new Map();

export function PaperSheet({ label, look, gone, caption, hidden, highlights, commented, atoms, blocks, tables, onChange, nodes, touched = NONE, edits = NO_EDITS, origins = NO_ORIGINS, pasteNow = false, sources = [], notesAtFoot = false, onOpenParagraph, openHint, omitted, format = DEFAULT_FORMAT, whole = false, zoom = 1, playing = false, onPaged }: {
  /** How a screen reader names the sheet. */
  label: string;
  look?: SheetLook;
  /** Blocks the work no longer has, shown for what was in them. They take no number from the ones it has. */
  gone?: ReadonlySet<string> | undefined;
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
  commented?: ReadonlyMap<string, readonly { from: number; to: number }[]> | undefined;
  /** The changes that are not in the words, as `mergeVersions` answers them. */
  atoms?: MergedVersions["atoms"] | undefined; blocks?: MergedVersions["blocks"] | undefined; tables?: MergedVersions["tables"] | undefined;
  /** A difference shows the number of its change; the number moves the replay to it. */
  onChange?: (change: number) => void;
  onOpenParagraph?: (id: string) => void; openHint?: (id: string) => string;
  nodes: readonly DocumentNodeV3[]; touched?: ReadonlySet<string>; edits?: ReadonlyMap<string, ParagraphEdit>;
  origins?: ReadonlyMap<string, readonly Origin[] | null>; pasteNow?: boolean; sources?: readonly unknown[];
  /** Footnotes as on the editor's sheet: a raised number in the text and the note's words at the foot of the sheet. */
  notesAtFoot?: boolean;
  /** Blocks left off the sheet. The rest keeps the numbers it has in the whole work. */
  omitted?: ReadonlySet<string> | undefined;
}) {
  // Numbered once, in document order, so the number in the text and the one at the foot are the same.
  const numbers = new Map<string, Map<number, number>>();
  const notes: { number: number; note: FootnoteLike; block: string }[] = [];
  if (notesAtFoot) {
    for (const node of nodes) {
      // A note the work no longer has takes no number: its words stand in the text, struck through.
      if (gone?.has(node.id)) continue;
      node.children.forEach((child, i) => {
        if (child.type !== "footnote" || atoms?.get(node.id)?.get(i) === "removed") return;
        const number = notes.length + 1;
        notes.push({ number, note: child, block: node.id });
        numbers.set(node.id, (numbers.get(node.id) ?? new Map<number, number>()).set(i, number));
      });
    }
  }
  // As in the replay prototype, no paragraph steps back; the touched one is marked for assistive technology only.
  const cover = replayCover(nodes);
  // ED-OGL-POPISI: per level; only a v5 list item carries a level, so v1 to v4 number exactly as before.
  const standing = useMemo(() => (gone?.size ? nodes.filter((node) => !gone.has(node.id)) : nodes), [nodes, gone]);
  const ordered = orderedListNumbers(standing.map(node => replayRichBlock(node) ?? node), { levels: true });
  const labels = new Map(standing.map((node, i) => [node.id, ordered[i] ?? null]));
  // The same numbers the editor draws before the headings (its `numberedHeadings`), from the one chapter projection.
  const chapters = useMemo(() => new Map(deriveChapters({ schemaVersion: 1, nodes: standing } as unknown as VersionedDocument).chapters.map((c) => [String(c.blockId), c.number])), [standing]);
  const bodyRef = useRef<HTMLDivElement>(null);
  const past = usePastBudget(useMemo(() => nodes.map((node) => replayRichBlock(node) ?? node), [nodes]));
  const { cuts, end } = usePages(bodyRef, { format, whole, zoom, playing, drawn: [nodes, JSON.stringify([...edits]), omitted, highlights, commented, atoms, blocks], onPaged });
  const captions = captionNumbers();
  const equations = equationNumbers();
  const block = (node: DocumentNodeV3, gapAs: "div" | "li" = "div") => {
    const rich = replayRichBlock(node) ?? node;
    const type = replayRichBlock(node)?.type;
    // A formula the work no longer has takes no number.
    const equation = gone?.has(node.id) ? undefined : equations(rich);
    const counted = gone?.has(node.id) ? undefined : captions(rich);
    const figureNumber = (type === "image" || type === "table") ? counted?.value ?? 0 : 0;
    if (omitted?.has(node.id)) return null;
    const [before] = (cuts.get(node.id) ?? []).filter((cut) => cut.at === 0);
    const sheetBlock = <SheetBlock look={look} chapter={chapters.get(node.id)} align={format.numberPosition} cuts={cuts.get(node.id)?.filter((cut) => cut.at > 0)} highlights={highlights?.get(node.id)} commented={commented?.get(node.id)} atoms={atoms?.get(node.id)} change={blocks?.get(node.id)} table={tables?.get(node.id)} onChange={onChange} key={node.id} numberLabel={labels.get(node.id) ?? null} figure={figureNumber} equation={equation} node={node} sources={sources} edit={edits.get(node.id) ?? null} origins={origins.get(node.id) ?? null} pasteNow={pasteNow}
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
      <div className={`manuscript ${paper.text}`} role="document" aria-label={label}>
        {caption !== undefined && <div className={look?.caption} data-caption="">{caption}</div>}
        {hidden !== undefined && <p className="visually-hidden">{hidden}</p>}
        {cover && <header data-cover="">{[cover.study, cover.place, cover.date].filter(Boolean).map((field, i) => <p key={i}>{field}</p>)}</header>}
        {/* blockRuns reads only the block types, which v3 shares with v1. */}
        <PastBudget.Provider value={past}>
        <div className={`${paper.body} ${manuscript.writing}`} ref={bodyRef} data-figure-title={format.captions?.figure === "above" ? "above" : undefined}>
          {blockRuns([...nodes] as DocumentNode[]).map((run) => run.kind === "list" ? <ul className={paper.list} key={run.items[0]!.id}>{run.items.map((node) => block(node, "li"))}</ul>
            : run.kind === "quote" ? <blockquote key={run.items[0]!.id}>{run.items.map((node) => block(node))}</blockquote> : block(run.node))}
        </div>
        </PastBudget.Provider>
        {footNotes.length > 0 && (
          <div className={paper.footNotes} role="group" aria-label={m.footnotesTitle} data-sheet-footnotes="" style={end ? { marginTop: end.fill } : undefined}>
            {footNotes.map((note) => <p key={note.number}><sup>{note.number}</sup> <FootnoteWords note={note.note} cite={(cited) => citationLabel(cited, sources)} /></p>)}
          </div>
        )}
        {end && <PageBand end align={format.numberPosition} label={String(end.label ?? "")} fill={footNotes.length > 0 ? 0 : end.fill} />}
      </div>
    </SheetFrame>
  );
}
