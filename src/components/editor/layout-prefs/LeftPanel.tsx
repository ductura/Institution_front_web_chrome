"use client";

import { Button, Details, PanelTabs } from "@ductura/ui";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { createPortal } from "react-dom";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";

import { blockPosition, currentHeading, numberedHeadings, type NumberedHeading } from "@/editor";
import { editorPanelLayoutsHr as t, messagesHr } from "@/lib/i18n/messages.hr";

import { assistHr } from "../../../../packages/app/src/host/editor/assist/messages.hr";
import { filterHeadings } from "../../../../packages/app/src/host/editor/assist/jump";
import { bibliographyLinkLabel } from "../../../../packages/app/src/host/editor/toc/messages.hr";
import { CopyTocButton } from "../../../../packages/app/src/host/editor/toc/CopyTocButton";
import { outlineOnly, setOutlineOnly, watchOutlineOnly } from "../../../../packages/app/src/host/editor/shell/outline-only";
import { requestChapterMenu, startWizardEvent } from "../../../../packages/app/src/host/editor/left/chapter-menu-event";
import { menuFocusTarget } from "../../../../packages/app/src/host/editor/left/chapter-menu-keys";
import { ChapterLength } from "../../../../packages/app/src/host/editor/chapter-length/ChapterLength";
import { chapterWords } from "../../../../packages/app/src/host/editor/left/word-counts";
import { useChapterTargets } from "../../../../packages/app/src/host/editor/chapter-length/use-chapter-targets";
import { progressRatio } from "../../../../packages/app/src/host/editor/left/left-model";
import leftStyles from "../../../../packages/app/src/host/editor/left/Left.module.css";
import { leftHr } from "../../../../packages/app/src/host/editor/left/messages.hr";
import { useFigureCount } from "../../../../packages/app/src/host/editor/left/use-left";
import { requestDialog, useDialogOffered, useDialogRequest } from "../commands/dialog-request";
import { useWorkspaceEditor } from "../experience/WorkspaceDocument";
import { OglButton, OglField, OglFoot, OglModal } from "../ogl-modal/OglModal";
import { useEditorRead } from "../use-editor-read";
import styles from "../SidePanels.module.css";
import rail from "./LeftRailLayouts.module.css";
import { layoutPrefsHr as prefsHr } from "./messages.hr";
import { onRevealSection } from "./reveal-section";
import { PrikazMenu } from "./PrikazMenu";
import { partOrder, type LayoutPreferences, type LeftPart, type PanelLayout, type RowPart, type SubMode } from "./preferences";

const w = messagesHr.workspace;
/** The chapter's sheet (facts, role, goal, tasks) stands among the lower parts; the prototype opens it from "⋯" instead. */
const chapterSheetLabel = "Ovo poglavlje";
type RailGroup = "structure" | "notes" | "history";
const RAIL_GROUPS: readonly RailGroup[] = ["structure", "notes", "history"];
// STUD-2 (package `.leftRows`: "Struktura rada", "Moje bilješke", "Povijest rada"). Every lower part lands under one of the
// package's three rows; none is dropped, each keeps its own section (and `data-rail-section`) inside the row.
// Decision (13. 12.): the student's own jottings, "Odloženo" and "Nit rada", are the notes; "Povijest dokumenta" is the
// history; all that describes or steers the work itself ("Što sada", the thesis, "Zahtjevi", "Prikazi i fusnote",
// "Napredak", "Rokovi", the chapter's sheet) is the structure, as is any part added later until it is placed otherwise.
const groupOf = (id: string): RailGroup => (id === "stash" || id === "thread" ? "notes" : id === "history" ? "history" : "structure");
/** Opens a section of the column and the package row (`data-rail-group`) that holds it, or it would open out of sight. */
const openSection = (section: HTMLDetailsElement) => {
  section.open = true;
  const group = section.parentElement?.closest<HTMLDetailsElement>("details[data-rail-group]");
  if (group) group.open = true;
};
const headingKey = (heading: NumberedHeading) => heading.id ?? `pos-${heading.pos}`;
const headingNumber = ({ number }: NumberedHeading) => number && !number.endsWith(".") ? number + "." : number;
const headingLabel = (heading: NumberedHeading) => `${headingNumber(heading)} ${heading.title || messagesHr.outline.untitledHeading}`;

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
  const first = useRef<HTMLInputElement>(null);
  const add = () => {
    if (!title.trim()) { setError(m.required); return; }
    if (!insertChapter(editor, title, level, before)) { setError(m.unavailable); return; }
    onAdded();
  };
  // The sample's window (tools.js `chapter`): three fields and the footer. Portalled out of the sheet, whose centred text and paper
  // colours it would inherit from the add button's row.
  return createPortal(<OglModal title={m.title} onClose={onClose} initialFocus={first} error={error}>
    <OglField name={m.name}>
      <input ref={first} type="text" value={title} aria-invalid={error ? true : undefined} onChange={(e) => { setTitle(e.currentTarget.value); setError(""); }}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); add(); } }} />
    </OglField>
    <OglField name={m.level}>
      <select value={String(level)} onChange={(e) => setLevel(e.currentTarget.value === "3" ? 3 : 2)}>
        <option value="2">{leftHr.chapter.label}</option>
        <option value="3">{m.subheading}</option>
      </select>
    </OglField>
    <OglField name={m.position}>
      <select value={before} onChange={(e) => { setBefore(e.currentTarget.value); setError(""); }}>
        <option value="end">{m.end}</option>
        {headings.flatMap((heading) => heading.level !== 1 && heading.id
          ? [<option key={heading.id} value={heading.id}>{m.before(headingLabel(heading))}</option>] : [])}
      </select>
    </OglField>
    <OglFoot>
      <OglButton kind="quiet" onClick={onClose}>{m.cancel}</OglButton>
      <OglButton kind="primary" onClick={add}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h14M12 5v14" />
        </svg>
        {m.add}
      </OglButton>
    </OglFoot>
  </OglModal>, document.body);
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
  if (!editor) return null;
  // The sample's #tail: the add action while the sheet is writable, "Kraj rada" when it is only read.
  if (!enabled) return <div className={leftStyles.chapterTail} data-chapter-tail=""><span>{leftHr.addChapter.endOfWork}</span></div>;
  return <div className={leftStyles.chapterTail} data-chapter-tail="">
    <button type="button" aria-haspopup="dialog" onClick={open}>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 12h14M12 5v14" />
      </svg>
      {leftHr.addChapter.title}
    </button>
    {adding && <NewChapter editor={editor} headings={numberedHeadings(editor.state.doc)} onClose={() => setAdding(false)} onAdded={() => {
      setAdding(false);
      requestAnimationFrame(() => { if (!editor.isDestroyed && editor.isEditable) editor.chain().focus().scrollIntoView().run(); });
    }} />}
  </div>;
}

/** `footer` (ED-37) stands under the sections in every layout, as the prototype's rail footer. */
export type LeftSections = Partial<Record<"requirements" | "figures" | "stash" | "progress" | "deadlines" | "thread" | "history" | "chapter" | "footer" | "top" | "thesis", ReactNode>> & {
  // `top` (ED-PROTOTIP-USKLADI) stands above the structure in every layout: the prototype's "Sljedeći korak".
  /** The student's "Povijest rada": one row that opens the window with the versions, the copies and the restore. `history` is a part drawn in the column (the teacher's timeline). */
  openHistory?: () => void;
  // ED-PROTO-JEDNAKO (L4, L6): `railTools` is "Traži naslov" with its chips, drawn under the head of "Struktura"; the query is the
  // list's, which shows the matching headings. `thesis` is the dashed thesis button under it, over the work's title.
  /** Panel uređivača: the first of "Što sada" as a gold card over the chapters. */
  lead?: ReactNode;
  /** Panel uređivača: the writing help of a chapter, under its own row while the cursor is in it. */
  coach?: (headingId: string) => ReactNode;
  railTools?: (search: { query: string; onQuery: (query: string) => void }) => ReactNode;
  thesis?: ReactNode;
  /** STUD-2: the faculty card over the panel. Nothing is drawn without a title. */
  faculty?: {
    title: string; kind?: string; program?: string; href?: string;
    destination?: "works" | "courses";
    /** Sample `.institution` ("Moji radovi i novi rad"): when given, the card is a button that opens this dialog; `close` shuts it. */
    works?: (close: () => void) => ReactNode;
  } | null;
  /** A hook (called on every render, in the same order) giving the number of stashed pieces, for the tab "Odloženo N" of layout b. */
  stashCount?: () => number;
  /** The manuscript title belongs to the host, separate from the numbered outline. */
  workTitle?: string | null;
  /** A verified read-only manuscript supplies its own headings without mounting a writing session. */
  reader?: { headings: NumberedHeading[]; jump: (id: string | null) => void };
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

/** A new first-level heading ends the previous foldable chapter. */
export function activeChapterOf<H extends { level: number; pos: number }>(headings: readonly H[], current: H | undefined): H | undefined {
  const parent = current && headings.findLast(({ level, pos }) => level <= 2 && pos <= current.pos);
  return parent?.level === 2 ? parent : undefined;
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

/** ED-CIJELI: `.rbar` under a chapter row; read out as a progress bar with the words (and the goal) as its title. */
function RowBar({ heading, words, goal, longest }: { heading: NumberedHeading; words: number; goal: { min: number | null; max: number | null } | undefined; longest: number }) {
  const percent = barPercent(words, goal, longest);
  const title = prefsHr.barTitle(words, goal?.min ?? goal?.max ?? null);
  // ED-PIKSEL: as the prototype's `.rbar`, a line of its own under the chapter's row (not laid over it).
  return <span className={leftStyles.rbarRow} role="progressbar" aria-label={headingLabel(heading)} aria-valuetext={title} aria-valuemin={0} aria-valuemax={100}
    aria-valuenow={percent} title={title} data-row-bar=""><i style={{ inlineSize: `${percent}%` }} /></span>;
}

// IDE-B1: a folded details element still mounts its children. Start the history reads on first open,
// then keep the selected version and the import listener alive when the section is folded again.
function HistoryDetails({ children }: { children: ReactNode }) {
  const [visited, setVisited] = useState(false);
  return <Details summary={t.leftSections.history} data-rail-section="history"
    onToggle={(event) => { if (event.currentTarget.open) setVisited(true); }}>
    {visited && children}
  </Details>;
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
  const written = useEditorRead(editor, outlineOf, NO_OUTLINE);
  const reader = editor ? undefined : sections.reader;
  const data: Outline = reader ? { headings: reader.headings, current: undefined } : written;
  const targets = useChapterTargets(editor !== null);
  // STUD-2: the find row and the (?) only where a host can open them (not in a read-only view).
  const canFind = useDialogOffered("palette");
  const canHelp = useDialogOffered("shortcuts");
  // ED-POB-69: where the one window of view modes can open, "Prikaz" is its door and holds no menu of its own.
  const oneWindow = useDialogOffered("reading");
  const longest = Math.max(1, ...data.headings.flatMap((heading, index) => (heading.level === 2 ? [data.words?.[index] ?? 0] : [])));
  const wordsByPosition = new Map(data.headings.map((heading, index) => [heading.pos, data.words?.[index]]));
  // ED-70 "Potpoglavlja": a chapter is folded by the chosen mode, flipped by its own button. Choosing a
  // mode again starts over, as the prototype's "Rasklopljena"/"Sklopljena" set every chapter at once.
  const [toggled, setToggled] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => { setToggled(new Set()); }, [parts.subs]);
  const activeChapter = activeChapterOf(data.headings, data.current);
  const foldedByMode = (heading: NumberedHeading) => foldedBySubs(parts.subs, heading, activeChapter);
  // The help follows the cursor's chapter; a click on the row of the open one folds it away until another chapter is chosen.
  const [coachShut, setCoachShut] = useState(false);
  const coached = sections.coach && editor && !coachShut ? activeChapter : undefined;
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
  const jumpReader = (id: string | null) => {
    onJump();
    requestAnimationFrame(() => reader?.jump(id));
  };
  const go = (heading: NumberedHeading) => {
    if (reader) return jumpReader(heading.id);
    if (!editor || editor.isDestroyed) return;
    const pos = heading.id ? blockPosition(editor.state.doc, heading.id) : heading.pos;
    if (pos === null) return;
    editor.chain().setTextSelection(pos + 1).scrollIntoView().run();
    onJump();
    // On a phone the closing drawer gives the focus back to its button, which puts the page at the top again, so the
    // chapter is brought into view once more after that.
    requestAnimationFrame(() => { if (!editor.isDestroyed) { editor.view.focus(); editor.commands.scrollIntoView(); } });
  };
  // ED-70 "Donji dijelovi": Zahtjevi stay first and Povijest dokumenta last; the parts between follow
  // the person's order, hidden ones left out. "Povijest dokumenta" is a group only for a caller that gives it.
  // A part the person hid is drawn anyway once something asks to reveal it (the proof's "make a note" opens the notebook in "stash").
  const [forced, setForced] = useState<readonly string[]>([]);
  const hiddenKey = parts.hideParts?.join(",") ?? "";
  useEffect(() => { setForced([]); }, [hiddenKey]);
  const shownParts = partOrder(parts).filter((part) => !(parts.hideParts?.includes(part) ?? false) || forced.includes(part));
  // ED-RASPORED (layout c, sample `.subhead`): one of the three rows opens as a page of its own, with a row back to the chapters.
  const [subPage, setSubPage] = useState<RailGroup | null>(null);
  const keys: (keyof typeof t.leftSections)[] = ["requirements", ...shownParts, ...(sections.history !== undefined ? ["history" as const] : [])];
  // ED-CIJELI: "Prikazi i fusnote" carries the number of tables, figures and footnotes; ED-RASPORED: as the sample's count
  // chip at the row's end (`.row small`), so the row never breaks onto two lines in a narrow rail.
  const figureCount = useFigureCount(editor);
  const stashed = sections.stashCount?.() ?? 0;
  const content = keys.map((key) => ({
    id: key, label: t.leftSections[key] as string,
    // The chip is the summary's ::after (CSS), so the shared Details keeps a plain-text summary; it is read as ", n".
    count: key === "figures" ? figureCount : undefined,
    content: sections[key] ?? <p className="rail-empty">{t.emptyGroup}</p>,
  }));
  // ED-PIKSEL: the prototype's accordion (`.raccs`) is only the parts under the list; what the app has besides (Zahtjevi, the
  // chapter's sheet, Povijest dokumenta) follows them, as sections of the same kind. ED-RASPORED: the same in every layout.
  const accordion = [
    ...content.filter(({ id }) => id !== "requirements" && id !== "history"),
    ...content.filter(({ id }) => id === "requirements"),
    ...(sections.chapter !== undefined ? [{ id: "chapter" as const, label: chapterSheetLabel, content: sections.chapter }] : []),
    ...content.filter(({ id }) => id === "history"),
  ];
  const grouped = (group: RailGroup) => accordion.filter(({ id }) => groupOf(id) === group);
  const part = ({ id, label, content: section, ...rest }: (typeof accordion)[number] & { count?: number }) => (
    id === "history" ? <HistoryDetails key={id}>{section}</HistoryDetails> :
    <Details key={id} summary={label} data-rail-section={id}
      {...(rest.count !== undefined ? { className: rail.counted, style: { "--rail-count": `"${rest.count}"` } as CSSProperties } : {})}>
      {section}
    </Details>
  );
  // ED-PROTOTIP-USKLADI: the prototype's "…" on a chapter row. The cursor goes to the chapter (the editor keeps its
  // focus where it is) and the chapter sheet below the list opens its "Više radnji" menu for it.
  const openActions = (heading: NumberedHeading, anchor: HTMLElement) => {
    if (!editor || editor.isDestroyed || !editor.isEditable) return;
    const pos = heading.id ? blockPosition(editor.state.doc, heading.id) : heading.pos;
    if (pos === null) return;
    editor.chain().setTextSelection(pos + 1).scrollIntoView().run();
    // In a tab or subpage the chapter panel may not be mounted yet. Reveal its own group first;
    // the same post-render path then opens the existing panel and supplies a live anchor.
    if (layout !== "a" && sections.chapter !== undefined) {
      if (layout === "b") setTab("structure");
      else setSubPage("structure");
      setRevealed((old) => ({ id: "chapter", n: (old?.n ?? 0) + 1, chapterAnchor: layout === "b" ? anchor : null }));
      return;
    }
    // The chapter sheet is a folded section under the list: open it, or its menu would open out of sight.
    const sheet = anchor.closest("[data-rail-scroll]")?.querySelector<HTMLDetailsElement>("details[data-rail-section=\"chapter\"]");
    if (sheet) openSection(sheet);
    requestChapterMenu(undefined, anchor);
  };
  const more = (heading: NumberedHeading) => editor?.isEditable ? <Button tone="quiet" className="outline__more rmore" aria-haspopup="dialog"
    aria-label={t.chapterActions(heading.title || messagesHr.outline.untitledHeading)} onClick={(event) => openActions(heading, event.currentTarget)}>
    <span aria-hidden="true">⋯</span>
  </Button> : null;
  // Both writing and reading use the full outline. First-level headings are destinations too.
  const searching = query.trim() !== "";
  const anyOpen = !searching && withKids.size > 0 && !allFolded;
  const rows = visibleHeadings(data.headings, searching ? () => false : isFolded);
  // Match once per search, keeping the previous top-level heading as the parent
  // instead of slicing the entire prefix for every subheading of a long work.
  let parentId: string | null = null;
  const hits = searching ? filterHeadings(rows.map((heading) => {
    const id = headingKey(heading);
    if (heading.level === 1) parentId = null;
    if (heading.level === 2) parentId = id;
    return { id, heading, title: heading.title, number: heading.number, parentId: heading.level === 3 ? parentId : null };
  }), query, "matches") : [];
  const visible = new Set(hits.flatMap((h) => h.parentId ? [h.id, h.parentId] : [h.id]));
  const shownRows = !searching ? rows : rows.filter((heading) => visible.has(headingKey(heading)));
  const [picked, setPicked] = useState(0);
  const total = hits.length;
  const at = picked < total ? picked : 0;
  const choice = hits[at];
  const changeQuery = (text: string) => { setPicked(0); setQuery(text); };
  // STUD-2 (package `.subhead`): "Sadržaj rada", then quiet icons: the search (it opens "Traži naslov"), ≡ (only the headings),
  // ⧉ (copy the contents) and fold all. ED-RASPORED: the same head and list in every layout; b and c differ only under the list.
  const [findOpen, setFindOpen] = useState(false);
  const [worksOpen, setWorksOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const showFind = findOpen || searching;
  const dismissFind = () => { changeQuery(""); setFindOpen(false); };
  const searchKey = (event: KeyboardEvent<HTMLElement>) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !target.closest("[data-rail-tools]") ||
        event.defaultPrevented || event.nativeEvent.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (searching) changeQuery("");
      else {
        dismissFind();
        event.currentTarget.querySelector<HTMLButtonElement>("[data-head-icon=find]")?.focus();
      }
      return;
    }
    if (!choice || !["Enter", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === "Enter") {
      dismissFind();
      go(choice.heading);
    } else {
      setPicked(menuFocusTarget(event.key, at, total) ?? at);
    }
  };
  const foldName = allFolded ? t.expandAll : t.collapseAll;
  const workTitle = sections.workTitle?.trim() ?? "";
  const railHead = <>
    <div className="outline__head"><h2>{editor || reader
      ? <Button tone="quiet" className="outline__top" title={leftHr.tools.toTop(workTitle)} onClick={() => goTop()}>{t.structureHeading}</Button>
      : t.structureHeading}</h2>
      {sections.railTools && <Button tone="quiet" className="outline__mini" data-head-icon="find" aria-pressed={showFind}
        aria-label={assistHr.jump.searchLabel} title={assistHr.jump.searchLabel} onClick={() => showFind ? dismissFind() : setFindOpen(true)}>
        <span aria-hidden="true" /></Button>}
      <Button tone="quiet" className="outline__mini" aria-pressed={outlineOn} title={t.outlineOnlyTitle} aria-label={t.outlineOnly}
        onClick={() => setOutlineOnly(!outlineOn)}><span aria-hidden="true">≡</span></Button>
      <CopyTocButton className="outline__mini" label={t.copyToc} title={t.copyToc} />
      {withKids.size > 0 && <Button tone="quiet" className="outline__mini" data-head-icon={allFolded ? "unfold" : "fold"}
        aria-label={foldName} title={foldName} onClick={() => foldAll(!allFolded)}><span aria-hidden="true" /></Button>}
      {editor && !editor.isDestroyed && editor.isEditable && <Button tone="quiet" className="outline__add" aria-haspopup="dialog"
        aria-label={leftHr.addChapter.title} title={leftHr.addChapter.title} onClick={() => setAdding(true)}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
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
    {showFind && sections.railTools?.({ query, onQuery: changeQuery })}
    {choice && <div role="status" data-heading-match="">
      <span>{assistHr.jump.selected(at + 1, total, headingLabel(choice.heading))}</span>
      <small>{assistHr.jump.keys}</small>
    </div>}
  </>;
  const goTop = () => {
    if (reader) return jumpReader(null);
    if (!editor || editor.isDestroyed) return;
    editor.chain().setTextSelection(1).run();
    const sheet = editor.view.dom.closest("article") ?? editor.view.dom;
    sheet.scrollIntoView({ block: "start" });
    onJump();
    requestAnimationFrame(() => { if (!editor.isDestroyed) editor.view.focus(); });
  };
  // A request to reveal a section (the notebook form asks for "stash"): its group is shown (b selects the group's tab, c opens the
  // group's page, a opens the group's row), then the section's own Details opens.
  const scroll = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<string>();
  const [revealed, setRevealed] = useState<{ id: string; n: number; chapterAnchor?: HTMLElement | null } | null>(null);
  useEffect(() => onRevealSection((id) => {
    setTab(groupOf(id));
    setSubPage(groupOf(id));
    setForced((old) => (old.includes(id) ? old : [...old, id]));
    setRevealed((old) => ({ id, n: (old?.n ?? 0) + 1 }));
  }), []);
  // After the render, so a section hidden until now already has its Details.
  useEffect(() => {
    if (!revealed) return;
    const section = scroll.current?.querySelector<HTMLDetailsElement>(`details[data-rail-section="${revealed.id}"]`);
    if (!section) return;
    openSection(section);
    if (revealed.chapterAnchor !== undefined) {
      const anchor = revealed.chapterAnchor?.isConnected ? revealed.chapterAnchor : section.querySelector<HTMLElement>("summary");
      requestChapterMenu(undefined, anchor);
    }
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
    <p className="rail-empty">{reader ? w.readerEmpty : w.structureEmpty}</p>
    {editor && !editor.isDestroyed && editor.isEditable && <Button tone="quiet" data-start-wizard=""
      onClick={() => window.dispatchEvent(new Event(startWizardEvent))}>{w.startWizard}</Button>}
  </>;
  const list = <>
    {data.headings.length === 0 ? noHeads
      : searching && shownRows.length === 0 ? <p className="rail-empty" role="status">{assistHr.jump.none}</p>
      : <ol className="outline" data-reader-outline={reader ? "" : undefined}>
        {shownRows.map((heading) => {
          const words = wordsByPosition.get(heading.pos);
          const target = heading.id ? targets.get(heading.id) : undefined;
          // ED-STRUKTURA (sample `data-progress`, `--rowDone`): a chapter with a goal and some words draws a 2 px line along the row's foot.
          const done = row.bar && heading.level === 2 && (target?.min || target?.max) ? barPercent(words ?? 0, target, longest) : 0;
          // ED-PIKSEL (prototype rail.js `railA`): `.car`, `.ram` with `.rnum` and `.rt` (title, "za popraviti"), `.rst` (the state dot), `.rmore`.
          const coach = heading === coached && !searching && heading.id ? sections.coach?.(heading.id) : null;
          return <li key={headingKey(heading)} data-level={heading.level} className={`outline__item ra l${heading.level}`} data-coached={coach ? "" : undefined}
          data-progress={done > 0 ? "" : undefined} style={done > 0 ? { "--rowDone": `${done}%` } as CSSProperties : undefined}>
          {/* STUD-2 (package): a folded chapter has no caret; the chapter's own row opens it. Only an open one shows "▾" to fold it
              again, and while none is open the rows carry no caret column at all. */}
          {withKids.has(heading) && !searching && !isFolded(heading) ? <Button tone="quiet" className="car" aria-expanded={true}
            aria-label={t.foldChapter(heading.title || messagesHr.outline.untitledHeading)} onClick={() => fold(heading)}>
            <span aria-hidden="true">▾</span>
          </Button> : anyOpen && <span className="car" aria-hidden="true" />}
          <Button tone="quiet" className="outline__link ram" title={headingLabel(heading)} aria-current={heading === data.current ? "location" : undefined}
            aria-expanded={searching ? undefined : sections.coach && heading.level === 2 ? coach !== null : withKids.has(heading) ? !isFolded(heading) : undefined}
            onClick={() => { if (sections.coach) setCoachShut(coach !== null && heading === data.current); if (withKids.has(heading) && !searching && isFolded(heading)) fold(heading); go(heading); }}>
            <span className="rnum">{headingNumber(heading)}</span>
            <span className="rt">{heading.title || messagesHr.outline.untitledHeading}
              {row.words && words !== undefined && <ChapterLength words={words} target={target} />}
              {heading.id && row.flags && sections.chapterMarks?.(heading.id, words ?? 0, { status: false, flags: true })}</span>
          </Button>
          {/* STUD-2: the percent only against a goal the chapter has; without one, or before the first word counts, the row ends with nothing (never "0%"). */}
          {row.bar && heading.level === 2 && (target?.min || target?.max) && barPercent(words ?? 0, target, longest) > 0
            ? <span className="rchip" aria-hidden="true" data-row-chip="">{barPercent(words ?? 0, target, longest)}%</span> : null}
          {heading.id && row.status && <span className="rst">{sections.chapterMarks?.(heading.id, words ?? 0, { status: true, flags: false })}</span>}
          {more(heading)}
          {!reader && row.bar && heading.level === 2 && <RowBar heading={heading} words={wordsByPosition.get(heading.pos) ?? 0}
            goal={heading.id ? targets.get(heading.id) : undefined} longest={longest} />}
          {coach}
        </li>;
        })}
      </ol>}
    {editor && hasLiterature && !searching && <Button tone="quiet" className="rtool" data-rail-row="literature" onClick={toLiterature}>
      <span>{bibliographyLinkLabel(data.headings)}</span>
    </Button>}
  </>;
  const outline = <nav aria-label={messagesHr.outline.label} onKeyDownCapture={searchKey}>{railHead}{list}</nav>;
  // STUD-2 (package `.leftRows`): "Pronađi alat" opens the palette (only where a host offers it, not in a read-only view).
  const findRow = editor && canFind && <Button tone="quiet" className="rtool" data-rail-row="find" aria-keyshortcuts="Control+K" onClick={() => requestDialog("palette")}>
    <span>{leftHr.tools.find}</span><kbd aria-hidden="true">{leftHr.tools.findKeys}</kbd>
  </Button>;
  // What each of the package's three rows holds; "Struktura rada" also has "Što sada" and the thesis.
  const groupBody = (group: RailGroup) => group === "structure" ? <>
    {sections.top && <Details summary={leftHr.requirements.card} data-rail-section="next">{sections.top}</Details>}
    {sections.thesis && <div data-rail-row="thesis">{sections.thesis}</div>}
    {grouped("structure").map(part)}
  </> : grouped(group).map(part);
  const groups = RAIL_GROUPS.filter((group) => group === "structure" || grouped(group).length > 0);
  const groupCount = (group: RailGroup) => (group === "notes" && stashed > 0 ? stashed : undefined);

  // The foot stays outside the scrolling part (`data-rail-scroll`): the shell's CSS makes it a sibling under the scroll, so it
  // never lies over the lowest controls (axe target-size: a button foot would obscure them at the top of the scroll).
  const faculty = sections.faculty && sections.faculty.title.trim() !== "" ? sections.faculty : null;
  const facultySub = faculty && leftHr.facultySub(faculty.kind, faculty.program);
  const destination = messagesHr.shell.nav[faculty?.destination ?? "works"].toLocaleLowerCase("hr");
  const facultyBody = faculty && <>
    <span data-rail-crest="" aria-hidden="true" />
    <span><b>{faculty.title}</b>{facultySub && <small>{facultySub}</small>}</span>
    {(faculty.works || faculty.href) && <><span className="visually-hidden">, {destination}</span><span data-rail-switch="" aria-hidden="true" /></>}
  </>;
  // "Prikaz" is a disclosure: Escape closes it and puts the focus back on its row.
  const viewRef = useRef<HTMLDetailsElement>(null);
  // A choice in the menu closes it, so the menu does not stay open behind the dialog it opens.
  const closeViewOnChoice = (event: MouseEvent<HTMLDetailsElement>) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target?.closest("[data-rail-view-menu] button") || target.closest("dialog, [role=\"dialog\"]")) return;
    // An entry that opens a dialog keeps the menu open: the dialog sits inside it and a closed disclosure would hide it. The dialog closes the menu itself.
    if (target.closest("[aria-haspopup=\"dialog\"]")) return;
    event.currentTarget.open = false;
  };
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
      {faculty && (faculty.works
        ? <button type="button" data-rail-faculty="" aria-haspopup="dialog" title={leftHr.faculty(faculty.title, destination)} onClick={() => setWorksOpen(true)}>{facultyBody}</button>
        : faculty.href
        ? <a data-rail-faculty="" href={faculty.href} title={leftHr.faculty(faculty.title, destination)}>{facultyBody}</a>
        : <div data-rail-faculty="">{facultyBody}</div>)}
      {faculty?.works && worksOpen && createPortal(faculty.works(() => setWorksOpen(false)), document.body)}
      {layout === "c" && subPage !== null && groups.includes(subPage)
        // ED-RASPORED (layout c, sample `.subhead` over `.leftRows`): the row's page, a row back to the chapters, then its parts.
        ? <div className={rail.page} data-rail-sections="" data-rail-subpage={subPage}>
          <Button tone="quiet" className={rail.row} data-rail-back="" onClick={() => setSubPage(null)}><span>{leftHr.tools.back}</span></Button>
          <h2 className={rail.subhead} data-rail-subhead="">{leftHr.groups[subPage]}</h2>
          {groupBody(subPage)}
        </div>
        : <>
          {sections.lead}
          {outline}
          <div data-rail-sections="">
            {/* STUD-2 (package `.leftRows`): under the chapters, rows with an icon; "Pronađi alat" first. */}
            {findRow}
            {layout === "b"
              // ED-RASPORED (layout b, sample `.filters`): the three rows as tabs on one line, the chosen one's parts under them.
              ? <div className={rail.tabs}><PanelTabs label={w.structureLabel} selected={tab && groups.includes(tab as RailGroup) ? tab : "structure"} onChange={setTab}
                tabs={groups.map((group) => ({ id: group, label: leftHr.groupTabs[group], content: groupBody(group),
                  ...(groupCount(group) !== undefined ? { count: { value: stashed, label: t.stashCount(stashed) } } : {}) }))} /></div>
              : layout === "c"
                // ED-RASPORED (layout c): the three rows lead to a page each, the row's own icon in front.
                ? groups.map((group) => <Button key={group} tone="quiet" className={rail.row} data-rail-open={group}
                  onClick={() => setSubPage(group)}><span>{leftHr.groups[group]}</span>
                  {groupCount(group) !== undefined && <span className={rail.count}>{groupCount(group)}</span>}</Button>)
                : <>
                  <Details summary={leftHr.groups.structure} data-rail-group="structure">{groupBody("structure")}</Details>
                  {groups.includes("notes") && <Details summary={leftHr.groups.notes} data-rail-group="notes">{groupBody("notes")}</Details>}
                  {groups.includes("history") && <Details summary={leftHr.groups.history} data-rail-group="history">{groupBody("history")}</Details>}
                </>}
            {/* The third of the package's rows holds nothing of its own here: like the sample's, it opens the window. */}
            {sections.openHistory && <Button tone="quiet" className={rail.row} data-rail-open="history" aria-haspopup="dialog" onClick={sections.openHistory}>
              <span>{leftHr.groups.history}</span></Button>}
          </div>
        </>}
    </div>
    {sections.footer}
    {/* STUD-2 (package `.preferences`): "Prikaz" closes the column; the way of listing and "Prilagodi panel" live here. */}
    <div className={styles.panelHeading} data-rail-variant="">
      <details data-rail-view="" ref={viewRef} onKeyDown={closeView} onClick={closeViewOnChoice}
        onToggle={(event) => { if (event.currentTarget.open && document.activeElement?.tagName === "SUMMARY") event.currentTarget.querySelector<HTMLElement>("[role=\"menuitemradio\"][aria-checked=\"true\"]")?.focus(); }}>
        <summary {...(oneWindow ? { "aria-haspopup": "dialog" as const, onClick: (event: MouseEvent) => { event.preventDefault(); requestDialog("reading"); } } : {})}>{leftHr.tools.view}</summary>
        {!oneWindow && <PrikazMenu layout={layout} onLayout={onLayout} settings={settings} onPicked={closeViewMenu} />}
      </details>
      {editor && canHelp && <Button tone="quiet" className="outline__mini" data-rail-help="" aria-label={leftHr.tools.shortcuts} title={leftHr.tools.shortcuts}
        aria-keyshortcuts="Control+/" onClick={() => requestDialog("shortcuts")}><span aria-hidden="true" /></Button>}</div>
  </>;
}


