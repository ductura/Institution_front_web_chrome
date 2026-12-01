"use client";

import { Button, Details, PanelTabs } from "@ductura/ui";
import { useEditorState } from "@tiptap/react";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import { blockPosition, currentHeading, numberedHeadings, type NumberedHeading } from "@/editor";
import { editorPanelLayoutsHr as t, messagesHr } from "@/lib/i18n/messages.hr";

import { assistHr } from "../../../../packages/app/src/host/editor/assist/messages.hr";
import { filterHeadings } from "../../../../packages/app/src/host/editor/assist/jump";
import { CopyTocButton } from "../../../../packages/app/src/host/editor/toc/CopyTocButton";
import { outlineOnly, setOutlineOnly, watchOutlineOnly } from "../../../../packages/app/src/host/editor/shell/outline-only";
import { requestChapterMenu } from "../../../../packages/app/src/host/editor/left/chapter-menu-event";
import { ChapterLength } from "../../../../packages/app/src/host/editor/chapter-length/ChapterLength";
import { editorChapterWordCounts } from "../../../../packages/app/src/host/editor/chapter-length/chapter-length";
import { useChapterTargets } from "../../../../packages/app/src/host/editor/chapter-length/use-chapter-targets";
import { useLocalEditor } from "../LocalDocument";
import styles from "../SidePanels.module.css";
import { partOrder, type LayoutPreferences, type LeftPart, type PanelLayout, type RowPart } from "./preferences";

const w = messagesHr.workspace;
const headingKey = (heading: NumberedHeading) => heading.id ?? `pos-${heading.pos}`;
const headingLabel = (heading: NumberedHeading) => `${heading.number}. ${heading.title || messagesHr.outline.untitledHeading}`;

/** `footer` (ED-37) stands under the sections in every layout, as the prototype's rail footer. */
export type LeftSections = Partial<Record<"requirements" | "figures" | "stash" | "progress" | "deadlines" | "thread" | "history" | "chapter" | "footer" | "top" | "thesis", ReactNode>> & {
  // `top` (ED-PROTOTIP-USKLADI) stands above the structure in every layout: the prototype's "Sljedeći korak".
  // ED-PROTO-JEDNAKO (L4, L6): `railTools` is "Traži naslov" with its chips, drawn under the head of "Struktura"; the query is the
  // list's, which shows the matching headings. `thesis` is the dashed thesis button under it, over the work's title.
  railTools?: (search: { query: string; onQuery: (query: string) => void }) => ReactNode;
  thesis?: ReactNode;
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

const ALL_ROW: Record<RowPart, boolean> = { words: true, status: true, flags: true };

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

/** ED-70 "Potpoglavlja": whether the mode alone folds a chapter; "Samo u aktivnom" leaves the active one open. */
export function foldedBySubs<H>(subs: LeftParts["subs"], chapter: H, active: H | undefined): boolean {
  return subs === "closed" || (subs === "active" && chapter !== active);
}

type Outline = { headings: NumberedHeading[]; current: NumberedHeading | undefined; words?: readonly number[] };

function ChapterCards({ outline, go, label, more }: {
  outline: Outline;
  go: (heading: NumberedHeading) => void;
  label: (heading: NumberedHeading) => ReactNode;
  /** EDF-1: the row's "…" (the chapter's actions), beside the open chapter and each of its subchapters. */
  more: (heading: NumberedHeading) => ReactNode;
}) {
  const [open, setOpen] = useState<string | null>(null);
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
      <h2>{t.subchapters}</h2>
      {children.map((heading) => <div key={headingKey(heading)} className={styles.chapterCardRow}>
        <Button tone="quiet" onClick={() => go(heading)}>{label(heading)}</Button>
        {more(heading)}
      </div>)}
      {children.length === 0 && <p>{t.noSubchapters}</p>}
    </div>;
  }

  return <div ref={list} className={styles.chapterCards}>
    {headings.filter((heading, index) => heading.level === 2 || firstChapter === -1 || index < firstChapter)
      .map((heading) => <Button key={headingKey(heading)} tone="quiet" data-chapter={headingKey(heading)}
        aria-current={heading === active ? "location" : undefined}
        onClick={() => { returnTo.current = headingKey(heading); setOpen(headingKey(heading)); }}>
        {label(heading)} <span aria-hidden="true">›</span>
      </Button>)}
    {headings.length === 0 && <p className="rail-empty">{w.structureEmpty}</p>}
  </div>;
}

export function LeftPanel({ layout, sections = {}, settings, onJump, row = ALL_ROW, parts = {} }: {
  layout: PanelLayout;
  /** ED-70: the "Potpoglavlja" mode and the order and hiding of "Donji dijelovi"; defaults show all, open. */
  parts?: LeftParts;
  /** ED-37: the row parts the person chose in "U retku poglavlja"; all by default. */
  row?: Record<RowPart, boolean>;
  sections?: LeftSections;
  settings: ReactNode;
  onJump: () => void;
}) {
  const editor = useLocalEditor();
  const data = useEditorState({ editor, selector: ({ editor: instance }): Outline => {
    if (!instance || instance.isDestroyed) return { headings: [], current: undefined };
    const { doc, selection } = instance.state;
    const headings = numberedHeadings(doc);
    return { headings, current: headings[currentHeading(headings, selection.from)], words: editorChapterWordCounts(doc) };
  } }) ?? { headings: [], current: undefined };
  const targets = useChapterTargets(editor !== null);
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
  const keys: (keyof typeof t.leftSections)[] = ["requirements", ...visibleParts(parts), ...(sections.history !== undefined ? ["history" as const] : [])];
  const content = keys.map((key) => ({
    id: key, label: t.leftSections[key], content: sections[key] ?? <p className="rail-empty">{t.emptyGroup}</p>,
  }));
  // ED-PROTOTIP-USKLADI: the prototype's "…" on a chapter row. The cursor goes to the chapter (the editor keeps its
  // focus where it is) and the chapter sheet below the list opens its "Više radnji" menu for it.
  const openActions = (heading: NumberedHeading, anchor: HTMLElement) => {
    if (!editor || editor.isDestroyed) return;
    const pos = heading.id ? blockPosition(editor.state.doc, heading.id) : heading.pos;
    if (pos === null) return;
    editor.chain().setTextSelection(pos + 1).scrollIntoView().run();
    requestChapterMenu(undefined, anchor);
  };
  const more = (heading: NumberedHeading) => <Button tone="quiet" className="outline__more" aria-haspopup="dialog"
    aria-label={t.chapterActions(heading.title || messagesHr.outline.untitledHeading)} onClick={(event) => openActions(heading, event.currentTarget)}>
    <span aria-hidden="true">…</span>
  </Button>;
  // ED-PROTO-JEDNAKO (L6): the prototype's order (rail.js `railA`): the head, "Traži naslov", the thesis, the work's title
  // (level 1, no number, `.rtitle`), then the chapters and subchapters; level 1 is not repeated among the rows.
  const titles = data.headings.filter(({ level }) => level === 1);
  const searching = query.trim() !== "";
  const rows = visibleHeadings(data.headings.filter(({ level }) => level !== 1), searching ? () => false : isFolded);
  const matching = !searching ? null : new Set(filterHeadings(data.headings.filter(({ level }) => level !== 1).map((heading, index, all) => {
    const parentHeading = heading.level === 3 ? all.slice(0, index).findLast(({ level }) => level === 2) : undefined;
    return { id: headingKey(heading), title: heading.title, parentId: parentHeading ? headingKey(parentHeading) : null };
  }), query).map(({ id }) => id));
  const shownRows = matching === null ? rows : rows.filter((heading) => matching.has(headingKey(heading)));
  // The prototype's `.rhead`: the word "Struktura", "Sklopi sve" as a word, then ≡ (only the headings) and ⧉ (copy the contents).
  const railHead = <>
    <div className="outline__head"><h2>{t.structureHeading}</h2>
      {withKids.size > 0 && layout !== "c" && <Button tone="quiet" onClick={() => foldAll(!allFolded)}>
        {allFolded ? t.expandAll : t.collapseAll}
      </Button>}
      <Button tone="quiet" className="outline__mini" aria-pressed={outlineOn} title={t.outlineOnlyTitle} aria-label={t.outlineOnly}
        onClick={() => setOutlineOnly(!outlineOn)}><span aria-hidden="true">≡</span></Button>
      <CopyTocButton className="outline__mini" label={t.copyToc} title={t.copyToc} />
    </div>
    {sections.railTools?.({ query, onQuery: setQuery })}
  </>;
  const list = <>
    {titles.map((heading) => <Button key={headingKey(heading)} tone="quiet" className="outline__title" onClick={() => go(heading)}>
      {heading.title || messagesHr.outline.untitledHeading}
    </Button>)}
    {data.headings.length === 0 ? <p className="rail-empty">{w.structureEmpty}</p>
      : searching && shownRows.length === 0 ? <p className="rail-empty">{assistHr.jump.none}</p>
      : <ol className="outline">
        {shownRows.map((heading) => <li key={headingKey(heading)} data-level={heading.level} className="outline__item">
          {withKids.has(heading) && !searching && <Button tone="quiet" aria-expanded={!isFolded(heading)}
            aria-label={t.foldChapter(heading.title || messagesHr.outline.untitledHeading)} onClick={() => fold(heading)}>
            <span aria-hidden="true">{isFolded(heading) ? "▸" : "▾"}</span>
          </Button>}
          <Button tone="quiet" className="outline__link" aria-current={heading === data.current ? "location" : undefined}
            onClick={() => go(heading)}>{label(heading)}</Button>
          {more(heading)}
        </li>)}
      </ol>}
  </>;
  // Layout c draws chapter cards in place of the list, under the same head (search, ≡, ⧉); a search shows the matching rows.
  const outline = <nav aria-label={messagesHr.outline.label}>
    {railHead}
    {sections.thesis}
    {layout === "c" && !searching ? <ChapterCards outline={data} go={go} label={label} more={more} /> : list}
  </nav>;

  return <>
    <div className={styles.panelHeading} data-rail-variant=""><span>{t.variants.left[layout]}</span>{settings}</div>
    {layout === "b" ? <PanelTabs label={w.structureLabel} tabs={[{ id: "structure", label: w.structure, content: <>{sections.top}{outline}{sections.chapter}</> }, ...content]} /> : <>
      {sections.top}
      {outline}
      {sections.chapter}
      <div data-rail-sections="">
        {content.map(({ id, label, content: section }) => <Details key={id} summary={label}>{section}</Details>)}
      </div>
    </>}
    {sections.footer}
  </>;
}
