"use client";

import { Button, Details, Dialog, PanelTabs, Select, TextField } from "@ductura/ui";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { Fragment, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";

import { blockPosition, currentHeading, numberedHeadings, type NumberedHeading } from "@/editor";
import { editorPanelLayoutsHr as t, messagesHr } from "@/lib/i18n/messages.hr";

import { assistHr } from "../../../../packages/app/src/host/editor/assist/messages.hr";
import { filterHeadings } from "../../../../packages/app/src/host/editor/assist/jump";
import { CopyTocButton } from "../../../../packages/app/src/host/editor/toc/CopyTocButton";
import { outlineOnly, setOutlineOnly, watchOutlineOnly } from "../../../../packages/app/src/host/editor/shell/outline-only";
import { addSubheading } from "../../../../packages/app/src/host/editor/left/chapter-actions";
import { requestChapterMenu, startWizardEvent } from "../../../../packages/app/src/host/editor/left/chapter-menu-event";
import { ChapterLength } from "../../../../packages/app/src/host/editor/chapter-length/ChapterLength";
import { chapterWords } from "../../../../packages/app/src/host/editor/left/word-counts";
import { useChapterTargets } from "../../../../packages/app/src/host/editor/chapter-length/use-chapter-targets";
import { progressRatio } from "../../../../packages/app/src/host/editor/left/left-model";
import leftStyles from "../../../../packages/app/src/host/editor/left/Left.module.css";
import { leftHr } from "../../../../packages/app/src/host/editor/left/messages.hr";
import { useWorkSnapshotOf } from "../../../../packages/app/src/host/editor/left/use-left";
import { requestDialog, useDialogOffered, useDialogRequest } from "../commands/dialog-request";
import { useWorkspaceEditor } from "../experience/WorkspaceDocument";
import { useEditorRead } from "../use-editor-read";
import styles from "../SidePanels.module.css";
import { layoutPrefsHr as prefsHr } from "./messages.hr";
import { onRevealSection } from "./reveal-section";
import { PrikazMenu } from "./PrikazMenu";
import { partOrder, type LayoutPreferences, type LeftPart, type PanelLayout, type RowPart, type SubMode } from "./preferences";

const w = messagesHr.workspace;
/** The chapter's sheet (facts, role, goal, tasks) stands among the lower parts; the prototype opens it from "⋯" instead. */
const chapterSheetLabel = "Ovo poglavlje";
type RailGroup = "structure" | "notes" | "history";
/** Opens a section of the column and the package row (`data-rail-group`) that holds it, or it would open out of sight. */
const openSection = (section: HTMLDetailsElement) => {
  section.open = true;
  const group = section.parentElement?.closest<HTMLDetailsElement>("details[data-rail-group]");
  if (group) group.open = true;
};
const headingKey = (heading: NumberedHeading) => heading.id ?? `pos-${heading.pos}`;
const headingLabel = (heading: NumberedHeading) => `${heading.number}. ${heading.title || messagesHr.outline.untitledHeading}`;

/** Re-resolve the destination at submit time. The editor's identity plugin assigns both new block IDs in this edit. */
export function insertChapter(editor: Editor, title: string, level: 2 | 3, before: string): boolean {
  const text = title.trim();
  if (!text || editor.isDestroyed || !editor.isEditable || !editor.view.editable) return false;
  const { doc } = editor.state;
  const at = before === "end" ? doc.content.size : numberedHeadings(doc).find((h) => h.level !== 1 && h.id === before)?.pos;
  if (at === undefined) return false;
  return editor.chain().insertContentAt(at, [
    { type: "heading", attrs: { level }, content: [{ type: "text", text }] },
    { type: "paragraph" },
  ]).setTextSelection(at + text.length + 3).run();
}

function NewChapter({ editor, headings, onClose, onAdded }: {
  editor: Editor;
  headings: NumberedHeading[];
  onClose: () => void;
  onAdded: () => void;
}) {
  const m = leftHr.addChapter;
  const [title, setTitle] = useState("");
  const [level, setLevel] = useState<2 | 3>(2);
  const [before, setBefore] = useState("end");
  const [error, setError] = useState("");
  const add = () => {
    if (!title.trim()) { setError(m.required); return; }
    if (!insertChapter(editor, title, level, before)) { setError(m.unavailable); return; }
    onAdded();
  };
  return <Dialog open title={m.title} onClose={onClose} actions={<>
    <Button tone="quiet" onClick={onClose}>{m.cancel}</Button>
    <Button onClick={add}>{m.add}</Button>
  </>}>
    <div className={leftStyles.stack}>
      <TextField label={m.name} value={title} error={error || undefined} onChange={(e) => { setTitle(e.currentTarget.value); setError(""); }}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); add(); } }} />
      <Select label={m.level} value={String(level)} onChange={(e) => setLevel(e.currentTarget.value === "3" ? 3 : 2)}
        options={[{ value: "2", label: leftHr.chapter.label }, { value: "3", label: m.subheading }]} />
      <Select label={m.position} value={before} onChange={(e) => { setBefore(e.currentTarget.value); setError(""); }}
        options={[{ value: "end", label: m.end }, ...headings.flatMap((heading) => heading.level !== 1 && heading.id
          ? [{ value: heading.id, label: m.before(headingLabel(heading)) }] : [])]} />
    </div>
  </Dialog>;
}

/** The sheet stays mounted when the outline closes on a phone. Its dialog is
 * also the target of Insert and the command palette. Resolve headings on open. */
export function SheetChapterAction() {
  const editor = useWorkspaceEditor();
  const editable = useEditorState({ editor, selector: ({ editor: current }) => !!current?.isEditable });
  const [adding, setAdding] = useState(false);
  const enabled = !!editor && !editor.isDestroyed && !!editable;
  const open = () => {
    if (editor && !editor.isDestroyed && editor.isEditable && editor.view.editable) setAdding(true);
  };
  useDialogRequest("chapter", open, enabled);
  if (!editor || !enabled) return null;
  return <div className={leftStyles.chapterTail} data-chapter-tail="">
    <Button tone="quiet" aria-haspopup="dialog" onClick={open}>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M5 12h14M12 5v14" />
      </svg>
      {leftHr.addChapter.title}
    </Button>
    {adding && <NewChapter editor={editor} headings={numberedHeadings(editor.state.doc)} onClose={() => setAdding(false)} onAdded={() => {
      setAdding(false);
      requestAnimationFrame(() => { if (!editor.isDestroyed && editor.isEditable) editor.chain().focus().scrollIntoView().run(); });
    }} />}
  </div>;
}

/** `footer` (ED-37) stands under the sections in every layout, as the prototype's rail footer. */
export type LeftSections = Partial<Record<"requirements" | "figures" | "stash" | "progress" | "deadlines" | "thread" | "history" | "chapter" | "footer" | "top" | "thesis", ReactNode>> & {
  // `top` (ED-PROTOTIP-USKLADI) stands above the structure in every layout: the prototype's "Sljedeći korak".
  // ED-PROTO-JEDNAKO (L4, L6): `railTools` is "Traži naslov" with its chips, drawn under the head of "Struktura"; the query is the
  // list's, which shows the matching headings. `thesis` is the dashed thesis button under it, over the work's title.
  railTools?: (search: { query: string; onQuery: (query: string) => void }) => ReactNode;
  thesis?: ReactNode;
  /** STUD-2: the faculty card over the panel (the institution, the course; with `href` a link to the student's works); nothing is drawn without a title. */
  faculty?: { title: string; kind?: string; program?: string; href?: string } | null;
  /** A hook (called on every render, in the same order) giving the number of stashed pieces, for the tab "Odloženo N" of layout b. */
  stashCount?: () => number;
  /** ED-CIJELI (prototype rail.js `titleRow`, `.rtitle`): the work's name over the chapters when the text has no level 1
   *  heading of its own (the chapters are level 2 and the title is the assignment's, EDF-3); it goes to the top of the sheet. */
  workTitle?: string | null;
  /** Screen-only manuscript metadata, independent of the optional institution card. */
  workAuthor?: string | null;
  workKind?: string;
  /** ED-37 (P2-6): what a chapter row shows after its title and words (the state dot, "za popraviti"); in every layout. */
  chapterMarks?: (headingId: string, words: number, show: { status: boolean; flags: boolean }) => ReactNode;
};

/** ED-37: the subchapters (level 3) that a folded chapter (level 2) hides in the list; the rest stay. */
export function visibleHeadings<H extends { level: number }>(headings: readonly H[], folded: (heading: H) => boolean): H[] {
  let hiding = false;
  return headings.filter((heading) => {
    if (heading.level <= 2) { hiding = heading.level === 2 && folded(heading); return true; }
    return !hiding;
  });
}

/** ED-37: the chapters (level 2) that have subchapters, the only ones with a fold button. */
export function foldable<H extends { level: number }>(headings: readonly H[]): Set<H> {
  return new Set(headings.filter((heading, index) => heading.level === 2 && (headings[index + 1]?.level ?? 0) > 2));
}

// ED-CIJELI: the prototype's row defaults (rail.js `DEF`): the word count is off, the bar, state dot and notes are on.
const ALL_ROW: Record<RowPart, boolean> = { words: false, bar: true, status: true, flags: true };

/**
 * ED-CIJELI (prototype rail.js `pct`): how far a chapter's bar is filled, 0 to 100: its words against the goal when
 * the assignment gives one, else against the longest chapter.
 */
export function barPercent(words: number, goal: { min?: number | null; max?: number | null } | undefined, longest: number): number {
  const ratio = progressRatio(words, goal ? { min: goal.min ?? undefined, max: goal.max ?? undefined } : undefined);
  return Math.round(100 * (ratio ?? Math.min(1, words / Math.max(1, longest))));
}

/** ED-70: what the left panel takes from "Potpoglavlja" and "Donji dijelovi". */
export type LeftParts = Pick<LayoutPreferences["left"], "order" | "hideParts" | "subs">;

/** ED-70: the parts between Zahtjevi and Povijest dokumenta, in the person's order, hidden ones left out. */
export function visibleParts(parts: LeftParts): LeftPart[] {
  return partOrder(parts).filter((part) => !(parts.hideParts?.includes(part) ?? false));
}

/** ED-70: the chapter (level 2) the cursor is in: the last one at or before the current heading. */
export function activeChapterOf<H extends { level: number; pos: number }>(headings: readonly H[], current: H | undefined): H | undefined {
  return current && headings.findLast(({ level, pos }) => level === 2 && pos <= current.pos);
}

/** ED-70 "Potpoglavlja": whether the mode alone folds a chapter; "Samo u aktivnom" leaves the active one open. STUD-2: no mode is "closed". */
export function foldedBySubs<H>(subs: SubMode | undefined, chapter: H, active: H | undefined): boolean {
  const mode = subs ?? "closed";
  return mode === "closed" || (mode === "active" && chapter !== active);
}

type Outline = { headings: NumberedHeading[]; current: NumberedHeading | undefined; words?: readonly number[] };

const NO_OUTLINE: Outline = { headings: [], current: undefined };

/** The chapters, the one the caret stands in and their words, read once typing pauses (`useEditorRead`). */
function outlineOf(editor: Editor): Outline {
  const { doc, selection } = editor.state;
  const headings = numberedHeadings(doc);
  return { headings, current: headings[currentHeading(headings, selection.from)], words: chapterWords(doc) };
}

function ChapterCards({ outline, go, label, more, meta, empty, sheet, onOpenChange, addSub, actions, activeKey }: {
  /** Prototype `railC` drill: the chapter's sheet (status, goal, deadline, info) shown under its bar. */
  sheet?: ReactNode;
  onOpenChange?: (open: boolean) => void;
  /** "+ Dodaj podnaslov" under the sub-chapter rows. */
  addSub?: (heading: NumberedHeading) => void;
  /** "Više radnji ⋯": the chapter's action sheet, anchored on the button. */
  actions?: (heading: NumberedHeading, anchor: HTMLElement) => void;
  /** The chapter the cursor is in (the drill's "Kursor je u poglavlju" hint). */
  activeKey?: string;
  /** The line (and the wizard) shown while the work has no chapters (prototype rail.js `noHeads`). */
  empty?: ReactNode;
  outline: Outline;
  go: (heading: NumberedHeading) => void;
  label: (heading: NumberedHeading) => ReactNode;
  /** EDF-1: the row's "…" (the chapter's actions), beside the open chapter and each of its subchapters. */
  more: (heading: NumberedHeading) => ReactNode;
  /** ED-CIJELI §2.1 (prototype `.rcm`, `.rbar`): the words against the goal and the bar, under a chapter card's title. */
  meta?: (heading: NumberedHeading) => ReactNode;
}) {
  const [open, setOpenState] = useState<string | null>(null);
  // Unmounting (a search, another layout) leaves the drill: the parent must show its own chapter section again.
  useEffect(() => () => onOpenChange?.(false), []); // eslint-disable-line react-hooks/exhaustive-deps
  const setOpen = (key: string | null) => { setOpenState(key); onOpenChange?.(key !== null); };
  const returnTo = useRef<string | null>(null);
  const back = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const headings = outline.headings.filter(({ level }) => level !== 1);
  const chapterIndex = headings.findIndex((heading) => headingKey(heading) === open);
  const chapter = headings[chapterIndex];
  const firstChapter = headings.findIndex(({ level }) => level === 2);
  const { current } = outline;
  const active = current && (headings.findLast(({ level, pos }) => level === 2 && pos <= current.pos) ?? current);

  useLayoutEffect(() => {
    if (open !== null) back.current?.focus();
    else if (returnTo.current !== null) {
      Array.from(list.current?.querySelectorAll("button") ?? [])
        .find((button) => button.dataset.chapter === returnTo.current)?.focus();
      returnTo.current = null;
    }
  }, [open]);

  if (chapter) {
    const next = headings.findIndex((heading, index) => index > chapterIndex && heading.level <= chapter.level);
    const children = headings.slice(chapterIndex + 1, next === -1 ? undefined : next);
    return <div className={styles.chapterCards}>
      <Button ref={back} tone="quiet" onClick={() => setOpen(null)}>{t.allChapters}</Button>
      <div className={styles.chapterCardRow}>
        <Button tone="quiet" onClick={() => go(chapter)}>{label(chapter)}</Button>
        {more(chapter)}
      </div>
      {sheet}
      {activeKey !== undefined && activeKey !== open && (() => {
        const there = headings.find((heading) => headingKey(heading) === activeKey);
        return there ? <Button tone="quiet" data-cursor-hint="" onClick={() => { go(there); setOpen(activeKey); }}>
          {t.cursorIn(headingLabel(there))}</Button> : null;
      })()}
      <h2>{t.subchapters}</h2>
      {children.map((heading) => <div key={headingKey(heading)} className={styles.chapterCardRow}>
        <Button tone="quiet" onClick={() => go(heading)}>{label(heading)}</Button>
        {more(heading)}
      </div>)}
      {children.length === 0 && <p>{t.noSubchapters}</p>}
      {addSub && chapter.level === 2 && <Button tone="quiet" data-add-sub="" onClick={() => addSub(chapter)}>{t.addSubchapter}</Button>}
      {actions && <Button tone="quiet" className="rmore" aria-haspopup="dialog" onClick={(event) => actions(chapter, event.currentTarget)}>
        {t.moreActions}
      </Button>}
    </div>;
  }

  return <div ref={list} className={styles.chapterCards}>
    {headings.filter((heading, index) => heading.level === 2 || firstChapter === -1 || index < firstChapter)
      .map((heading) => <Button key={headingKey(heading)} tone="quiet" data-chapter={headingKey(heading)}
        aria-current={heading === active ? "location" : undefined}
        onClick={() => { returnTo.current = headingKey(heading); go(heading); setOpen(headingKey(heading)); }}>
        <span className={styles.cardBody}><span>{label(heading)}</span>{meta?.(heading)}</span> <span aria-hidden="true">›</span>
      </Button>)}
    {headings.length === 0 ? empty ?? <p className="rail-empty">{w.structureEmpty}</p> : firstChapter === -1 && empty}
  </div>;
}

/** ED-CIJELI: `.rbar` under a chapter row; read out as a progress bar with the words (and the goal) as its title. */
function RowBar({ heading, words, goal, longest, inCard = false }: { heading: NumberedHeading; words: number; goal: { min: number | null; max: number | null } | undefined; longest: number; inCard?: boolean }) {
  const percent = barPercent(words, goal, longest);
  const title = prefsHr.barTitle(words, goal?.min ?? goal?.max ?? null);
  // In a card the bar is decoration: the card's text already says the words and the goal.
  if (inCard) return <span className={`${leftStyles.rbar} ${styles.cardBar}`} aria-hidden="true" data-row-bar=""><i style={{ inlineSize: `${percent}%` }} /></span>;
  // ED-PIKSEL: as the prototype's `.rbar`, a line of its own under the chapter's row (not laid over it).
  return <span className={leftStyles.rbarRow} role="progressbar" aria-label={headingLabel(heading)} aria-valuetext={title} aria-valuemin={0} aria-valuemax={100}
    aria-valuenow={percent} title={title} data-row-bar=""><i style={{ inlineSize: `${percent}%` }} /></span>;
}

export function LeftPanel({ layout, sections = {}, settings, onJump, onLayout, row = ALL_ROW, parts = {} }: {
  layout: PanelLayout;
  /** ED-PRIKAZ: the way of listing chosen in the "Prikaz" menu. */
  onLayout?: (layout: PanelLayout) => void;
  /** ED-70: the "Potpoglavlja" mode and the order and hiding of "Donji dijelovi"; defaults show all, open. */
  parts?: LeftParts;
  /** ED-37: the row parts the person chose in "U retku poglavlja"; all by default. */
  row?: Record<RowPart, boolean>;
  sections?: LeftSections;
  settings: ReactNode;
  onJump: () => void;
}) {
  const editor = useWorkspaceEditor();
  const data = useEditorRead(editor, outlineOf, NO_OUTLINE);
  const targets = useChapterTargets(editor !== null);
  // STUD-2: the find row and the (?) only where a host can open them (not in a read-only view).
  const canFind = useDialogOffered("palette");
  const canHelp = useDialogOffered("shortcuts");
  const longest = Math.max(1, ...data.headings.flatMap((heading, index) => (heading.level === 2 ? [data.words?.[index] ?? 0] : [])));
  const wordsByPosition = new Map(data.headings.map((heading, index) => [heading.pos, data.words?.[index]]));
  const label = (heading: NumberedHeading) => {
    const words = wordsByPosition.get(heading.pos);
    const target = heading.id ? targets.get(heading.id) : undefined;
    return <span>{headingLabel(heading)}{row.words && words !== undefined && <ChapterLength words={words} target={target} />}
      {heading.id && (row.status || row.flags) && sections.chapterMarks?.(heading.id, words ?? 0, { status: row.status, flags: row.flags })}</span>;
  };
  // ED-70 "Potpoglavlja": a chapter is folded by the chosen mode, flipped by its own button. Choosing a
  // mode again starts over, as the prototype's "Rasklopljena"/"Sklopljena" set every chapter at once.
  const [toggled, setToggled] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => { setToggled(new Set()); }, [parts.subs]);
  const activeChapter = activeChapterOf(data.headings, data.current);
  const foldedByMode = (heading: NumberedHeading) => foldedBySubs(parts.subs, heading, activeChapter);
  const isFolded = (heading: NumberedHeading) => foldedByMode(heading) !== toggled.has(headingKey(heading));
  const withKids = foldable(data.headings);
  const allFolded = withKids.size > 0 && [...withKids].every(isFolded);
  const fold = (heading: NumberedHeading) => setToggled((old) => {
    const next = new Set(old);
    if (!next.delete(headingKey(heading))) next.add(headingKey(heading));
    return next;
  });
  const foldAll = (shut: boolean) =>
    setToggled(new Set([...withKids].filter((heading) => foldedByMode(heading) !== shut).map(headingKey)));
  // ED-PROTO-JEDNAKO (L4): "Traži naslov" filters the rows of the list; "Samo naslovi" is the shell's one switch (outline-only.ts).
  const [query, setQuery] = useState("");
  const outlineOn = useSyncExternalStore(watchOutlineOnly, outlineOnly, () => false);
  const go = (heading: NumberedHeading) => {
    if (!editor || editor.isDestroyed) return;
    const pos = heading.id ? blockPosition(editor.state.doc, heading.id) : heading.pos;
    if (pos === null) return;
    editor.chain().setTextSelection(pos + 1).scrollIntoView().run();
    onJump();
    requestAnimationFrame(() => { if (!editor.isDestroyed) editor.view.focus(); });
  };
  // ED-70 "Donji dijelovi": Zahtjevi stay first and Povijest dokumenta last; the parts between follow
  // the person's order, hidden ones left out. "Povijest dokumenta" is a group only for a caller that gives it.
  // A part the person hid is drawn anyway once something asks to reveal it (the proof's "make a note" opens the notebook in "stash").
  const [forced, setForced] = useState<readonly string[]>([]);
  const hiddenKey = parts.hideParts?.join(",") ?? "";
  useEffect(() => { setForced([]); }, [hiddenKey]);
  const shownParts = partOrder(parts).filter((part) => !(parts.hideParts?.includes(part) ?? false) || forced.includes(part));
  // Layout c: while a chapter is opened (drilled) its sheet stands under its bar, so the accordion drops its own copy.
  const [drilled, setDrilled] = useState(false);
  // Layout c, prototype rail.js `railC`: a part under the list opens as a page of its own ("‹ Sva poglavlja", `h2.rsub`).
  const [subPage, setSubPage] = useState<string | null>(null);
  const keys: (keyof typeof t.leftSections)[] = ["requirements", ...shownParts, ...(sections.history !== undefined ? ["history" as const] : [])];
  // ED-CIJELI: "Prikazi i fusnote (n)" carries the number of tables, figures and footnotes, as the prototype's accordion does.
  const figureCount = useWorkSnapshotOf(editor).figures.length;
  const stashed = sections.stashCount?.() ?? 0;
  const content = keys.map((key) => ({
    id: key, ...(key === "stash" && layout === "b" ? { count: { value: stashed, label: t.stashCount(stashed) } } : {}),
    label: key === "figures" ? (layout === "b" ? t.leftTabShort.figures : `${t.leftSections[key]} (${figureCount})`)
      : key === "thread" && layout === "b" ? t.leftTabShort.thread : t.leftSections[key], content: sections[key] ?? <p className="rail-empty">{t.emptyGroup}</p>,
  }));
  // ED-PIKSEL: the prototype's accordion (`.raccs`) is only the parts under the list; what the app has besides (Zahtjevi, the
  // chapter's sheet, Povijest dokumenta) follows them, as sections of the same kind. In layout b the tabs keep the old order.
  const accordion = layout === "b" ? content : [
    ...content.filter(({ id }) => id !== "requirements" && id !== "history"),
    ...content.filter(({ id }) => id === "requirements"),
    ...(sections.chapter !== undefined && !drilled ? [{ id: "chapter" as const, label: chapterSheetLabel, content: sections.chapter }] : []),
    ...content.filter(({ id }) => id === "history"),
  ];
  // STUD-2 (package `.leftRows`: "Struktura rada", "Moje bilješke", "Povijest rada"). Layout a puts every lower part under one
  // of the package's three rows; none is dropped, each keeps its own section (and `data-rail-section`) inside the row.
  // Decision (13. 12.): the student's own jottings, "Odloženo" and "Nit rada", are the notes; "Povijest dokumenta" is the
  // history; all that describes or steers the work itself ("Što sada", the thesis, "Zahtjevi", "Prikazi i fusnote",
  // "Napredak", "Rokovi", the chapter's sheet) is the structure, as is any part added later until it is placed otherwise.
  const groupOf = (id: string): RailGroup => (id === "stash" || id === "thread" ? "notes" : id === "history" ? "history" : "structure");
  const grouped = (group: RailGroup) => accordion.filter(({ id }) => groupOf(id) === group);
  const part = ({ id, label, content: section }: (typeof accordion)[number]) => <Details key={id} summary={label} data-rail-section={id}>{section}</Details>;
  // ED-PROTOTIP-USKLADI: the prototype's "…" on a chapter row. The cursor goes to the chapter (the editor keeps its
  // focus where it is) and the chapter sheet below the list opens its "Više radnji" menu for it.
  const openActions = (heading: NumberedHeading, anchor: HTMLElement) => {
    if (!editor || editor.isDestroyed || !editor.isEditable) return;
    const pos = heading.id ? blockPosition(editor.state.doc, heading.id) : heading.pos;
    if (pos === null) return;
    editor.chain().setTextSelection(pos + 1).scrollIntoView().run();
    // The chapter sheet is a folded section under the list: open it, or its menu would open out of sight.
    const sheet = anchor.closest("[data-rail-scroll]")?.querySelector<HTMLDetailsElement>("details[data-rail-section=\"chapter\"]");
    if (sheet) openSection(sheet);
    requestChapterMenu(undefined, anchor);
  };
  // Prototype "+ Dodaj podnaslov": an empty level-3 heading after the chapter's last line, the cursor in it.
  const addSubchapter = (heading: NumberedHeading) => {
    if (!editor || editor.isDestroyed) return;
    const from = heading.id ? blockPosition(editor.state.doc, heading.id) : heading.pos;
    if (from === null) return;
    addSubheading(editor, from, heading.level);
  };
  const more = (heading: NumberedHeading) => editor?.isEditable ? <Button tone="quiet" className="outline__more rmore" aria-haspopup="dialog"
    aria-label={t.chapterActions(heading.title || messagesHr.outline.untitledHeading)} onClick={(event) => openActions(heading, event.currentTarget)}>
    <span aria-hidden="true">⋯</span>
  </Button> : null;
  // ED-CIJELI §2.1 (layout C, prototype `.rcm` and `.rbar` in `.rcc`): a chapter card says its words against the goal, and draws the bar.
  const cardMeta = (heading: NumberedHeading) => {
    if (heading.level !== 2) return null;
    const words = wordsByPosition.get(heading.pos) ?? 0;
    const goal = heading.id ? targets.get(heading.id) : undefined;
    return <span className={styles.cardMeta}>
      <small>{prefsHr.barTitle(words, goal?.min ?? goal?.max ?? null)}</small>
      {row.bar && <RowBar heading={heading} words={words} goal={goal} longest={longest} inCard />}
    </span>;
  };
  // ED-PROTO-JEDNAKO (L6): the prototype's order (rail.js `railA`): the head, "Traži naslov", the thesis, the work's title
  // (level 1, no number, `.rtitle`), then the chapters and subchapters; level 1 is not repeated among the rows.
  const titles = data.headings.filter(({ level }) => level === 1);
  const searching = query.trim() !== "";
  const anyOpen = !searching && withKids.size > 0 && !allFolded;
  const rows = visibleHeadings(data.headings.filter(({ level }) => level !== 1), searching ? () => false : isFolded);
  const matching = !searching ? null : new Set(filterHeadings(data.headings.filter(({ level }) => level !== 1).map((heading, index, all) => {
    const parentHeading = heading.level === 3 ? all.slice(0, index).findLast(({ level }) => level === 2) : undefined;
    return { id: headingKey(heading), title: heading.title, parentId: parentHeading ? headingKey(parentHeading) : null };
  }), query).map(({ id }) => id));
  const shownRows = matching === null ? rows : rows.filter((heading) => matching.has(headingKey(heading)));
  // ED-CIJELI §2.1 (layout B, prototype `.rbdet`): the chapter's details stand under its own row, not under the whole list.
  const detailsRow = layout === "b" && sections.chapter !== undefined ? shownRows.find((heading) => heading === activeChapter) : undefined;
  // STUD-2 (package `.subhead`): "Sadržaj rada", then quiet icons: the search (it opens "Traži naslov"), ≡ (only the headings),
  // ⧉ (copy the contents) and fold all. Layout c (the phone's cards) keeps the search open, as it has no other way to it.
  const [findOpen, setFindOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const showFind = findOpen || searching || layout === "c";
  const foldName = allFolded ? t.expandAll : t.collapseAll;
  const workTitle = sections.workTitle?.trim() ?? "";
  // STUD-2 (package): the column has no line with the work's name. In layout a "Sadržaj rada" itself takes the reader to the
  // work's start (the first level 1 heading, else the top), with the name in its title; layouts b and c keep the name's line.
  const topName = (titles[0]?.title ?? "").trim() || workTitle;
  const toTop = () => (titles[0] ? go(titles[0]) : goTop());
  const railHead = <>
    <div className="outline__head"><h2>{layout === "a" && editor
      ? <Button tone="quiet" className="outline__top" title={leftHr.tools.toTop(topName)} onClick={toTop}>{t.structureHeading}</Button>
      : t.structureHeading}</h2>
      {sections.railTools && layout !== "c" && <Button tone="quiet" className="outline__mini" data-head-icon="find" aria-pressed={showFind}
        aria-label={assistHr.jump.searchLabel} title={assistHr.jump.searchLabel} onClick={() => setFindOpen(!showFind)}>
        <span aria-hidden="true" /></Button>}
      <Button tone="quiet" className="outline__mini" aria-pressed={outlineOn} title={t.outlineOnlyTitle} aria-label={t.outlineOnly}
        onClick={() => setOutlineOnly(!outlineOn)}><span aria-hidden="true">≡</span></Button>
      <CopyTocButton className="outline__mini" label={t.copyToc} title={t.copyToc} />
      {withKids.size > 0 && layout !== "c" && <Button tone="quiet" className="outline__mini" data-head-icon={allFolded ? "unfold" : "fold"}
        aria-label={foldName} title={foldName} onClick={() => foldAll(!allFolded)}><span aria-hidden="true" /></Button>}
      {editor && !editor.isDestroyed && editor.isEditable && <Button tone="quiet" className="outline__add" aria-haspopup="dialog"
        aria-label={leftHr.addChapter.title} title={leftHr.addChapter.title} onClick={() => setAdding(true)}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M5 12h14M12 5v14" />
        </svg>
      </Button>}
    </div>
    {adding && editor && <NewChapter editor={editor} headings={data.headings} onClose={() => setAdding(false)} onAdded={() => {
      setAdding(false);
      setQuery("");
      onJump();
      requestAnimationFrame(() => { if (!editor.isDestroyed) editor.chain().focus().scrollIntoView().run(); });
    }} />}
    {showFind && sections.railTools?.({ query, onQuery: setQuery })}
  </>;
  const goTop = () => {
    if (!editor || editor.isDestroyed) return;
    editor.chain().setTextSelection(1).run();
    const sheet = editor.view.dom.closest("article") ?? editor.view.dom;
    sheet.scrollIntoView({ block: "start" });
    onJump();
    requestAnimationFrame(() => { if (!editor.isDestroyed) editor.view.focus(); });
  };
  // A request to reveal a section (the notebook form asks for "stash"): layout b selects its tab, the others open its Details.
  const scroll = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<string>();
  const [revealed, setRevealed] = useState<{ id: string; n: number } | null>(null);
  useEffect(() => onRevealSection((id) => {
    setTab(id);
    setSubPage(id);
    setForced((old) => (old.includes(id) ? old : [...old, id]));
    setRevealed((old) => ({ id, n: (old?.n ?? 0) + 1 }));
  }), []);
  // After the render, so a section hidden until now already has its Details.
  useEffect(() => {
    if (!revealed) return;
    const section = scroll.current?.querySelector<HTMLDetailsElement>(`details[data-rail-section="${revealed.id}"]`);
    if (section) openSection(section);
  }, [revealed]);
  // The search icon opens "Traži naslov" and puts the cursor in it.
  useEffect(() => {
    if (findOpen) scroll.current?.querySelector<HTMLInputElement>("[data-rail-tools] input")?.focus();
  }, [findOpen]);
  // STUD-2 (package "Literatura" under the chapters): the row takes the reader to the list of sources under the text, only where
  // the sheet has that list (the host's `sheetBottom`); it is looked for again whenever the text changes.
  const [hasLiterature, setHasLiterature] = useState(false);
  useEffect(() => { setHasLiterature(document.querySelector("[data-sheet-bibliography]") !== null); }, [data, editor]);
  const toLiterature = () => {
    document.querySelector<HTMLElement>("[data-sheet-bibliography]")?.scrollIntoView({ block: "start" });
    onJump();
  };
  // Prototype rail.js `noHeads`: with no chapter the rail says so and offers the three-step start (unless the text is read-only).
  const noHeads = <>
    <p className="rail-empty">{w.structureEmpty}</p>
    {editor && !editor.isDestroyed && editor.isEditable && <Button tone="quiet" data-start-wizard=""
      onClick={() => window.dispatchEvent(new Event(startWizardEvent))}>{w.startWizard}</Button>}
  </>;
  const list = <>
    {layout !== "a" && titles.length === 0 && workTitle !== "" && <Button tone="quiet" className="outline__title" onClick={goTop}>{workTitle}</Button>}
    {layout !== "a" && titles.map((heading) => <Button key={headingKey(heading)} tone="quiet" className="outline__title" onClick={() => go(heading)}>
      {heading.title || messagesHr.outline.untitledHeading}
    </Button>)}
    {data.headings.length === 0 ? noHeads
      : searching && shownRows.length === 0 ? <p className="rail-empty">{assistHr.jump.none}</p>
      : <ol className="outline">
        {shownRows.map((heading) => {
          const words = wordsByPosition.get(heading.pos);
          const target = heading.id ? targets.get(heading.id) : undefined;
          // ED-PIKSEL (prototype rail.js `railA`): `.car`, `.ram` with `.rnum` and `.rt` (title, "za popraviti"), `.rst` (the state dot), `.rmore`.
          return <Fragment key={headingKey(heading)}><li data-level={heading.level} className={`outline__item ra l${heading.level}`}>
          {/* STUD-2 (package): a folded chapter has no caret; the chapter's own row opens it. Only an open one shows "▾" to fold it
              again, and while none is open the rows carry no caret column at all. */}
          {withKids.has(heading) && !searching && !isFolded(heading) ? <Button tone="quiet" className="car" aria-expanded={true}
            aria-label={t.foldChapter(heading.title || messagesHr.outline.untitledHeading)} onClick={() => fold(heading)}>
            <span aria-hidden="true">▾</span>
          </Button> : anyOpen && <span className="car" aria-hidden="true" />}
          <Button tone="quiet" className="outline__link ram" title={headingLabel(heading)} aria-current={heading === data.current ? "location" : undefined}
            aria-expanded={withKids.has(heading) && !searching ? !isFolded(heading) : undefined}
            onClick={() => { if (withKids.has(heading) && !searching && isFolded(heading)) fold(heading); go(heading); }}>
            <span className="rnum">{heading.number}.</span>
            <span className="rt">{heading.title || messagesHr.outline.untitledHeading}
              {row.words && words !== undefined && <ChapterLength words={words} target={target} />}
              {heading.id && row.flags && sections.chapterMarks?.(heading.id, words ?? 0, { status: false, flags: true })}</span>
          </Button>
          {/* STUD-2: the percent only against a goal the chapter has; without one, or before the first word counts, the row ends with nothing (never "0%"). */}
          {row.bar && heading.level === 2 && (target?.min || target?.max) && barPercent(words ?? 0, target, longest) > 0
            ? <span className="rchip" aria-hidden="true" data-row-chip="">{barPercent(words ?? 0, target, longest)}%</span> : null}
          {heading.id && row.status && <span className="rst">{sections.chapterMarks?.(heading.id, words ?? 0, { status: true, flags: false })}</span>}
          {more(heading)}
          {row.bar && heading.level === 2 && <RowBar heading={heading} words={wordsByPosition.get(heading.pos) ?? 0}
            goal={heading.id ? targets.get(heading.id) : undefined} longest={longest} />}
        </li>
          {heading === detailsRow && <li className={styles.rowDetails} data-row-details="">{sections.chapter}</li>}
        </Fragment>;
        })}
      </ol>}
    {data.headings.length > 0 && !data.headings.some(({ level }) => level === 2) && noHeads}
    {layout === "a" && editor && hasLiterature && !searching && <Button tone="quiet" className="rtool" data-rail-row="literature" onClick={toLiterature}>
      <span>{leftHr.tools.literature}</span>
    </Button>}
  </>;
  // Layout c draws chapter cards in place of the list, under the same head (search, ≡, ⧉); a search shows the matching rows.
  const outline = <nav aria-label={messagesHr.outline.label}>
    {railHead}
    {layout !== "a" && sections.thesis}
    {layout === "c" && !searching ? <ChapterCards outline={data} go={go} label={label} more={more} meta={cardMeta} empty={noHeads}
      sheet={sections.chapter} onOpenChange={setDrilled} activeKey={activeChapter ? headingKey(activeChapter) : undefined}
      addSub={editor?.isEditable ? addSubchapter : undefined} actions={editor?.isEditable ? openActions : undefined} /> : list}
  </nav>;

  // The foot stays outside the scrolling part (`data-rail-scroll`): the shell's CSS makes it a sibling under the scroll, so it
  // never lies over the lowest controls (axe target-size: a button foot would obscure them at the top of the scroll).
  const faculty = sections.faculty && sections.faculty.title.trim() !== "" ? sections.faculty : null;
  const facultySub = faculty && leftHr.facultySub(faculty.kind, faculty.program);
  const facultyBody = faculty && <>
    <span data-rail-crest="" aria-hidden="true" />
    <span><b>{faculty.title}</b>{facultySub && <small>{facultySub}</small>}</span>
  </>;
  // "Prikaz" is a disclosure: Escape closes it and puts the focus back on its row.
  const viewRef = useRef<HTMLDetailsElement>(null);
  const closeViewMenu = () => { if (viewRef.current) viewRef.current.open = false; viewRef.current?.querySelector("summary")?.focus(); };
  const closeView = (event: KeyboardEvent<HTMLDetailsElement>) => {
    if (event.key !== "Escape" || !event.currentTarget.open) return;
    // The settings dialog opened from the menu answers its own Escape (React bubbles it here through the portal).
    if (event.target instanceof Element && event.target.closest("dialog, [role=\"dialog\"]")) return;
    event.stopPropagation();
    event.currentTarget.open = false;
    event.currentTarget.querySelector("summary")?.focus();
  };
  return <>
    <div data-rail-scroll="" ref={scroll}>
      {faculty && (faculty.href
        ? <a data-rail-faculty="" href={faculty.href} title={leftHr.faculty(faculty.title)}>{facultyBody}<span className="visually-hidden">, moji radovi</span><span data-rail-switch="" aria-hidden="true" /></a>
        : <div data-rail-faculty="">{facultyBody}</div>)}
      {layout === "c" && subPage !== null && accordion.some(({ id }) => id === subPage && id !== "chapter") ? (() => {
        const page = accordion.find(({ id }) => id === subPage)!;
        return <div data-rail-subpage={page.id}>
          <Button tone="quiet" className="rback" onClick={() => setSubPage(null)}>{t.allChapters}</Button>
          <h2 className="rsub">{page.label}</h2>
          {page.content}
        </div>;
      })() : layout === "b" ? <PanelTabs label={w.structureLabel} selected={tab} onChange={setTab} tabs={[{ id: "structure", label: w.structure, content: <>{sections.top}{outline}{detailsRow === undefined && sections.chapter}</> }, ...content]} /> : <>
        {layout === "c" && sections.top}
        {outline}
        <div data-rail-sections="">
          {layout === "c"
            ? accordion.filter(({ id }) => id !== "chapter").map(({ id, label }) => <Button key={id} tone="quiet" className="racc" data-rail-section={id}
              onClick={() => setSubPage(id)}><span>{label}</span><span aria-hidden="true">›</span></Button>)
            : <>
              {/* STUD-2 (package `.leftRows`): under the chapters, rows with an icon; "Pronađi alat" opens the palette (only where a host offers it, not in a read-only view), "Što sada" and the thesis are rows too. */}
              {editor && canFind && <Button tone="quiet" className="rtool" data-rail-row="find" aria-keyshortcuts="Control+K" onClick={() => requestDialog("palette")}>
                <span>{leftHr.tools.find}</span><kbd aria-hidden="true">{leftHr.tools.findKeys}</kbd>
              </Button>}
              <Details summary={leftHr.groups.structure} data-rail-group="structure">
                {sections.top && <Details summary={leftHr.requirements.card} data-rail-section="next">{sections.top}</Details>}
                {sections.thesis && <div data-rail-row="thesis">{sections.thesis}</div>}
                {grouped("structure").map(part)}
              </Details>
              {grouped("notes").length > 0 && <Details summary={leftHr.groups.notes} data-rail-group="notes">{grouped("notes").map(part)}</Details>}
              {grouped("history").length > 0 && <Details summary={leftHr.groups.history} data-rail-group="history">{grouped("history").map(part)}</Details>}
            </>}
        </div>
      </>}
    </div>
    {sections.footer}
    {/* STUD-2 (package `.preferences`): "Prikaz" closes the column; the way of listing and "Prilagodi panel" live here. */}
    <div className={styles.panelHeading} data-rail-variant="">
      <details data-rail-view="" ref={viewRef} onKeyDown={closeView}
        onToggle={(event) => { if (event.currentTarget.open && document.activeElement?.tagName === "SUMMARY") event.currentTarget.querySelector<HTMLElement>("[role=\"menuitemradio\"][aria-checked=\"true\"]")?.focus(); }}>
        <summary>{leftHr.tools.view}</summary>
        <PrikazMenu layout={layout} onLayout={onLayout} settings={settings} onPicked={closeViewMenu} />
      </details>
      {editor && canHelp && <Button tone="quiet" className="outline__mini" data-rail-help="" aria-label={leftHr.tools.shortcuts} title={leftHr.tools.shortcuts}
        aria-keyshortcuts="Control+/" onClick={() => requestDialog("shortcuts")}><span aria-hidden="true" /></Button>}</div>
  </>;
}
