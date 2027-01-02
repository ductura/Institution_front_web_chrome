"use client";

// ED-71: "Sadržaj na listu" (prototype features.js `#toc .tocbox`): when the
// person turns it on in Prikaz, the table of contents stands on the sheet above
// the text. It is drawn from the one chapter projection (createTocStore), so
// its numbers are those of the left panel and the export; a line jumps to its
// heading. It is not part of the text: nothing here edits the work.
import { captionNumbers } from "../../../../../editor-core/src/editor/appendix-numbers";
import { Mapping } from "@tiptap/pm/transform";
import type { Transaction } from "@tiptap/pm/state";
import { ContextMenu, type MenuEntry } from "@ductura/ui";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { NODE_ID_ATTRIBUTE } from "../../../../../editor-core/src/editor/interop";
import { changesPlainTextOnly } from "../../../../../editor-core/src/editor/text-only-edit";
import { APPENDIX_LABEL, appendixLetter } from "../../../../../editor-core/src/editor/appendix-numbers";
import { subLetter } from "../../../../../editor-core/src/editor/image-groups";
import { indexEntries, type IndexTermEntry } from "../../../../../editor-core/src/editor/index-terms";
import { createTocStore, EMPTY_TOC, goToHeading, type TocEditor } from "../../../../../editor-core/src/outline/index.ts";

import { useEscLayer } from "@/components/editor/esc-layers";

import { PageBand } from "../paged/PageBand";
import { labelOf, PAGED_KEY, type Drawn } from "../paged/paged-plugin";
import { captionText, listCaption } from "./caption-text";
import { bibliographyLinkLabel, tocHr as t } from "./messages.hr";
import { readSheetToc, readTocDepth, setSheetToc, setTocDepth, sheetTocKey, subscribeSheetToc, type TocDepth } from "./sheet-toc";
import styles from "./SheetToc.module.css";

export type SheetTocLine = { readonly key: string; readonly number: string; readonly title: string; readonly level: number };
/** A table or figure on the sheet (prototype `d.prikazi`): its place in the text, its number of its kind and its title. */
export type SheetTocPrikaz = { readonly pos: number; readonly n: number | string; readonly title: string };
/** ED-POB-141: a picture of a group: its letter in place of the figure number. */
export type SheetTocGroupPicture = { readonly pos: number; readonly letter: string; readonly title: string };
export type SheetTocPrikazi = {
  readonly tables: readonly SheetTocPrikaz[];
  readonly figures: readonly SheetTocPrikaz[];
  /** Code listings (prototype stem.js 137, "Popis ispisa" under the other lists): every code block, numbered. */
  readonly listings: readonly SheetTocPrikaz[];
  /** ED-POB-129: every block formula, numbered as the number beside it (equation-numbers.ts). */
  readonly formulas: readonly SheetTocPrikaz[];
  /** ED-POB-130: the chapters that are appendices, lettered as their headings. */
  readonly appendices: readonly SheetTocPrikaz[];
  /** ED-POB-131: the entries of the index, read only while the list stands on the sheet. */
  readonly index?: readonly IndexTermEntry[];
  readonly grouped?: readonly SheetTocGroupPicture[];
};
const NO_PRIKAZI: SheetTocPrikazi = { tables: [], figures: [], listings: [], formulas: [], appendices: [] };

type PrikazDoc = { descendants: (visit: (node: { type: { name: string }; attrs: Record<string, unknown>; textContent?: string }, pos: number) => boolean | void) => void };

/** The tables and figures of the text in their order, each numbered within its kind, as the prototype's
 *  "Popis tablica" and "Popis slika" (features.js 229) list them. */
export function sheetPrikazi(doc: PrikazDoc): SheetTocPrikazi {
  const tables: SheetTocPrikaz[] = [];
  const figures: SheetTocPrikaz[] = [];
  const listings: SheetTocPrikaz[] = [];
  const formulas: SheetTocPrikaz[] = [];
  const appendices: SheetTocPrikaz[] = [];
  const grouped: SheetTocGroupPicture[] = [];
  let open: { id: string; index: number } | null = null;
  // Captions in an appendix carry its letter, as in Word.
  const count = captionNumbers();
  const number = (type: string) => count({ type })!.value;
  doc.descendants((node, pos) => {
    const name = node.type.name;
    if (name === "heading") count({ type: name, ...node.attrs });
    const group = name === "image" ? node.attrs.group as { id: string; title?: string } | null | undefined : null;
    if (!group) open = null;
    else {
      const joins: boolean = open?.id === group.id;
      open = { id: group.id, index: joins ? open!.index + 1 : 0 };
      grouped.push({ pos, letter: subLetter(open.index), title: typeof node.attrs.title === "string" ? node.attrs.title.trim() : "" });
      // A group is one figure, listed under its own title.
      if (!joins) figures.push({ pos, n: number("image"), title: group.title ?? "" });
      return false;
    }
    if (name === "heading" && node.attrs.appendix === true) {
      appendices.push({ pos, n: appendices.length + 1, title: (node.textContent ?? "").trim() });
      return false;
    }
    if (name === "formula") {
      formulas.push({ pos, n: number(name), title: "" });
      return false;
    }
    if (name === "codeBlock") {
      const caption = typeof node.attrs.caption === "string" ? node.attrs.caption.trim() : "";
      listings.push({ pos, n: number(name), title: caption });
      return false;
    }
    // Tables and figures are top-level blocks. Do not visit text runs on a long sheet.
    if (name !== "table" && name !== "image") return false;
    const list = name === "table" ? tables : figures;
    const title = typeof node.attrs.title === "string" ? node.attrs.title.trim() : "";
    list.push({ pos, n: number(name), title });
    return false;
  });
  return tables.length + figures.length + listings.length + formulas.length + appendices.length === 0
    ? NO_PRIKAZI : { tables, figures, listings, formulas, appendices, ...(grouped.length > 0 ? { grouped } : {}) };
}

/** The live image and table are atomic node views. Only change their caption, never cells, titles or selection. */
export function showCaptions(view: { nodeDOM: (pos: number) => Node | null }, items: SheetTocPrikazi) {
  function show(caption: HTMLElement, label: string, item: SheetTocPrikaz) {
    // Its words are being written (caption/caption-inline.ts): only the number before them follows the work.
    const written = caption.querySelector("[data-caption-edit]");
    if (written) {
      const number = `${label} ${item.n}. `;
      if (written.previousSibling && written.previousSibling.textContent !== number) written.previousSibling.textContent = number;
      return;
    }
    // The sheet writes the pale "Naslov tablice" after the number itself (table-view.ts); it is no text of the caption.
    const text = !item.title && caption.hasAttribute("data-empty-caption") ? `${label} ${item.n}.` : captionText(label, item);
    if (caption.textContent !== text) {
      caption.textContent = text;
      // The sheet can mark a table's title as missing only after this (it opens for writing without an event), so the
      // words stand apart and table-sheet.css hides them beside the pale "Naslov tablice". A reader keeps them.
      const number = `${label} ${item.n}.`;
      if (!item.title && label === t.sheetTable && text !== number) {
        const words = caption.ownerDocument.createElement("span");
        words.setAttribute("data-untitled", "");
        words.textContent = text.slice(number.length);
        caption.textContent = number;
        caption.append(words);
      }
    }
    if (caption.hidden) caption.hidden = false;
    if (caption.style.overflowWrap !== "anywhere") caption.style.overflowWrap = "anywhere";
  }
  for (const item of items.tables) {
    const block = view.nodeDOM(item.pos);
    if (!(block instanceof HTMLElement) || !block.matches('[data-atom="table"]')) continue;
    const table = block.querySelector("table");
    if (table) show(table.caption ?? table.createCaption(), t.sheetTable, item);
  }
  for (const picture of items.grouped ?? []) {
    const block = view.nodeDOM(picture.pos);
    const caption = block instanceof HTMLElement && block.matches("figure[data-image]") ? block.querySelector("figcaption") : null;
    if (!caption || caption.querySelector("[data-caption-edit]")) continue;
    const text = [`(${picture.letter})`, picture.title].filter(Boolean).join(" ");
    if (caption.textContent !== text) caption.textContent = text;
    if (caption.hidden) caption.hidden = false;
  }
  const inGroup = new Set((items.grouped ?? []).map((picture) => picture.pos));
  for (const item of items.figures) {
    const block = view.nodeDOM(item.pos);
    if (inGroup.has(item.pos) || !(block instanceof HTMLElement) || !block.matches("figure[data-image]")) continue;
    const caption = block.querySelector("figcaption");
    if (caption) show(caption, t.sheetFigure, item);
  }
}

/** "Kazalo pojmova": each term with the pages of its places, its sub-terms under it, and what it points to. */
function IndexList({ entries, onJump, pageOf, onSettings }: { entries: readonly IndexTermEntry[]; onJump: (pos: number) => void; pageOf: PageOf; onSettings?: OpenTocSettings }) {
  if (entries.length === 0) return null;
  return (
    <>
      <ListTitle title={t.sheetIndex} list="prikazi" onSettings={onSettings} />
      <ol className={styles.list}>
        {entries.map((entry, i) => {
          const pages = [...new Set(entry.positions.map(pageOf).filter((page) => page !== null))];
          const pointer = [entry.see && t.indexSee(entry.see), entry.seeAlso && t.indexSeeAlso(entry.seeAlso)].filter(Boolean).join("; ");
          const below = entry.sub !== undefined && entries[i - 1]?.term === entry.term;
          const head = entry.sub === undefined ? entry.term : below ? entry.sub : `${entry.term}, ${entry.sub}`;
          const text = [head, pointer].filter(Boolean).join(", ");
          // A "see" entry points elsewhere, so it carries no page.
          return (
            <li key={`${entry.term}|${entry.sub}|${entry.see}|${entry.seeAlso}`}>
              <TocLine className={below ? styles.l2 : styles.l1} onClick={() => onJump(entry.positions[0]!)}
                page={entry.see || pages.length === 0 ? null : pages.join(", ")}>
                <span className={styles.text}>{text}</span>
              </TocLine>
            </li>
          );
        })}
      </ol>
    </>
  );
}

function samePrikazi(a: SheetTocPrikazi, b: SheetTocPrikazi): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** How long typing must pause before the list reads the text again for the new places of its tables and figures. */
export const PRIKAZI_IDLE_MS = 300;

/**
 * The tables and figures of the editor's text. A change of structure (a table, figure or listing added, removed or
 * retitled) reads the text at once. Typing plain text cannot change them, only move them, so a keystroke does not walk
 * the whole text (ZEL-WEB-EDITOR-LATENCIJA): their places are mapped through the typing until it pauses, then read anew.
 */
function usePrikazi(editor: TocEditor | null, listVisible: boolean, refreshed: number): { prikazi: SheetTocPrikazi; placeOf: (pos: number) => number } {
  const [prikazi, setPrikazi] = useState<SheetTocPrikazi>(NO_PRIKAZI);
  const typedSince = useRef(new Mapping());
  useEffect(() => {
    typedSince.current = new Mapping();
    if (!editor || editor.isDestroyed) { setPrikazi(NO_PRIKAZI); return; }
    if (!listVisible && !editor.schema.nodes.table && !editor.schema.nodes.image) return;
    let pending: ReturnType<typeof setTimeout> | undefined;
    const read = () => {
      if (pending !== undefined) { clearTimeout(pending); pending = undefined; }
      if (editor.isDestroyed) return;
      typedSince.current = new Mapping();
      const found = sheetPrikazi(editor.state.doc as unknown as PrikazDoc);
      const index = listVisible ? indexEntries(editor.state.doc) : [];
      const next = index.length > 0 ? { ...found, index } : found;
      showCaptions(editor.view, next);
      if (listVisible) setPrikazi((old) => (samePrikazi(old, next) ? old : next));
    };
    // Only a change of the text can change the tables and figures; a move of the caret does not.
    const onTransaction = ({ transaction }: { transaction: Transaction }) => {
      if (!transaction.docChanged) return;
      if (!changesPlainTextOnly(transaction)) { read(); return; }
      if (!listVisible) return;
      typedSince.current.appendMapping(transaction.mapping);
      if (pending !== undefined) clearTimeout(pending);
      pending = setTimeout(read, PRIKAZI_IDLE_MS);
    };
    // The host may install its image node views in a sibling effect of the same mount.
    let mounted = true;
    queueMicrotask(() => { if (mounted) read(); });
    editor.on("transaction", onTransaction);
    return () => {
      mounted = false;
      editor.off("transaction", onTransaction);
      if (pending !== undefined) clearTimeout(pending);
    };
  }, [editor, listVisible, refreshed]);
  return { prikazi, placeOf: (pos) => typedSince.current.map(pos) };
}

/** The page a place in the text is on, as the paged sheet numbers its feet; null when the sheet is not paged. */
export type PageOf = (pos: number) => number | string | null;
const NO_PAGES: PageOf = () => null;

/** The page of `pos` from the paged sheet's breaks: the last break at or before it, page 1 before the first. */
export function pageOfBreaks(drawn: Drawn | undefined): PageOf {
  if (!drawn || drawn.pages === 0) return NO_PAGES;
  return (pos) => {
    let low = 0;
    let high = drawn.breaks.length;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (drawn.breaks[mid]!.pos <= pos) low = mid + 1;
      else high = mid;
    }
    return labelOf(drawn, low === 0 ? 1 : drawn.breaks[low - 1]!.page);
  };
}

/** The heading positions by the outline's keys (the block id, or `heading-<i>` without one). */
function headingPositions(doc: TocDoc): Map<string, number> {
  const out = new Map<string, number>();
  let i = 0;
  doc.forEach((node, offset) => {
    if (node.type.name !== "heading") return;
    const raw = node.attrs[NODE_ID_ATTRIBUTE];
    const id = typeof raw === "string" && raw !== "" ? raw : null;
    out.set(id ?? `heading-${i}`, offset);
    i += 1;
  });
  return out;
}

type TocDoc = PrikazDoc & { forEach: (visit: (node: { type: { name: string }; attrs: Record<string, unknown> }, offset: number) => void) => void };
type PagedEditor = TocEditor & { on: (event: "transaction", fn: (e: { transaction: { getMeta: (key: unknown) => unknown } }) => void) => void; off: (event: "transaction", fn: (e: { transaction: { getMeta: (key: unknown) => unknown } }) => void) => void };

/** The page numbers of the paged sheet, read again only when the sheet draws its pages anew (not on every key). */
function usePages(editor: TocEditor | null, refreshed: number) {
  const [pages, setPages] = useState<{ pageOf: PageOf; headings: Map<string, number>; band?: Drawn }>({ pageOf: NO_PAGES, headings: new Map() });
  useEffect(() => {
    const ed = editor as PagedEditor | null;
    if (!ed || ed.isDestroyed) { setPages({ pageOf: NO_PAGES, headings: new Map() }); return; }
    const read = () => {
      if (ed.isDestroyed) return;
      const state = ed.state as unknown as { doc: TocDoc };
      const band = PAGED_KEY.getState(ed.state as never);
      setPages({ pageOf: pageOfBreaks(band), band, headings: headingPositions(state.doc) });
    };
    const onTransaction = ({ transaction }: { transaction: { getMeta: (key: unknown) => unknown } }) => { if (transaction.getMeta(PAGED_KEY)) read(); };
    read();
    ed.on("transaction", onTransaction);
    return () => { ed.off("transaction", onTransaction); };
  }, [editor, refreshed]);
  return pages;
}

/** One line as Word's table of contents draws it: the words, a leader of dots, the page number at the right. */
function TocLine({ className = "", onClick, children, page, full }: { className?: string; full?: string; onClick: () => void; children: ReactNode; page: string | number | null }) {
  return (
    <button type="button" className={`${styles.line} ${className}`} onClick={onClick}
      title={full} aria-label={full && page !== null ? `${full} ${page}` : full}>
      {children}
      {page === null ? null : <><span className={styles.leader} aria-hidden="true" /><span className={styles.page}>{page}</span></>}
    </button>
  );
}

/** Where a click on a list's title opens that list's settings. */
export type OpenTocSettings = (list: "toc" | "prikazi", at: { x: number; y: number }) => void;

/** A list's title; when the list has settings, a click on it opens them there. */
function ListTitle({ title, list, onSettings }: { title: string; list: "toc" | "prikazi"; onSettings?: OpenTocSettings }) {
  if (!onSettings) return <h2 className={styles.title}>{title}</h2>;
  return (
    <h2 className={styles.title}>
      <button type="button" className={styles.settings} aria-haspopup="menu" title={t.settings(title)}
        onClick={(event) => { const box = event.currentTarget.getBoundingClientRect(); onSettings(list, { x: box.left, y: box.bottom }); }}>{title}</button>
    </h2>
  );
}

function PrikazList({ title, label, items, onJump, pageOf, onSettings }: { title: string; label: string; items: readonly SheetTocPrikaz[]; onJump: (pos: number) => void; pageOf: PageOf; onSettings?: OpenTocSettings }) {
  if (items.length === 0) return null;
  return (
    <>
      <ListTitle title={title} list="prikazi" onSettings={onSettings} />
      <ol className={styles.list}>
        {items.map((item) => {
          // A formula has no title: its entry is the number that stands beside it.
          const { text, full } = label === t.sheetFormula ? { text: `${label} (${item.n})`, full: undefined }
            : label === APPENDIX_LABEL ? { text: `${label} ${appendixLetter(Number(item.n))}. ${item.title || t.untitled}`, full: undefined }
            : listCaption(label, item);
          return (
            <li key={item.pos}>
              <TocLine onClick={() => onJump(item.pos)} page={pageOf(item.pos)} full={full}>
                <span className={styles.text}>{text}</span>
              </TocLine>
            </li>
          );
        })}
      </ol>
    </>
  );
}

/** "Literatura" (prototype `jumpBib`): the list of sources under the text, when the sheet shows it. */
function jumpToLiterature() {
  const bib = document.getElementById("bib");
  if (!bib) return;
  bib.scrollIntoView({ block: "start" });
  if (!bib.hasAttribute("tabindex")) bib.setAttribute("tabindex", "-1");
  bib.focus({ preventScroll: true });
}

/**
 * The box itself, from its lines; `onSelect` gets the heading's block id. Drawn like Word's table of contents field
 * (Daniel 7. 12.): no frame, caption or note, the sheet's own type, each line ending in a dot leader and its page
 * number when the sheet is paged.
 */
export function SheetTocBox({ lines, onSelect, prikazi = NO_PRIKAZI, onJump = () => {}, pageOf = NO_PAGES, itemPage = pageOf, headingAt = () => undefined, band, depth = 3, onSettings }: {
  band?: Drawn; depth?: TocDepth; onSettings?: OpenTocSettings;
  lines: readonly SheetTocLine[]; onSelect: (key: string) => void; prikazi?: SheetTocPrikazi; onJump?: (pos: number) => void;
  pageOf?: PageOf; itemPage?: PageOf; headingAt?: (key: string) => number | undefined;
}) {
  const pageOfKey = (key: string) => { const pos = headingAt(key); return pos === undefined ? null : pageOf(pos); };
  return (
    <>
    <nav className={styles.box} aria-label={t.sheetLabel} data-sheet-toc="">
      <ListTitle title={t.sheetTitle} list="toc" onSettings={onSettings} />
      {lines.length === 0 ? <p className={styles.empty}>{t.sheetEmpty}</p> : (
        <ol className={styles.list}>
          {lines.filter((line) => line.level <= depth).map((line) => (
            <li key={line.key}>
              <TocLine className={line.level >= 3 ? styles.l3 : line.level === 2 ? styles.l2 : styles.l1}
                onClick={() => onSelect(line.key)} page={pageOfKey(line.key)}>
                <span className={styles.number}>{line.number}.</span>
                <span className={styles.text}>{line.title === "" ? t.untitled : line.title}</span>
              </TocLine>
            </li>
          ))}
        </ol>
      )}
      <TocLine className={styles.l1} onClick={jumpToLiterature} page={null}><span className={styles.text}>{bibliographyLinkLabel(lines)}</span></TocLine>
      <PrikazList title={t.sheetTables} label={t.sheetTable} items={prikazi.tables} onJump={onJump} pageOf={itemPage} onSettings={onSettings} />
      <PrikazList title={t.sheetFigures} label={t.sheetFigure} items={prikazi.figures} onJump={onJump} pageOf={itemPage} onSettings={onSettings} />
      <PrikazList title={t.sheetListings} label={t.sheetListing} items={prikazi.listings} onJump={onJump} pageOf={itemPage} onSettings={onSettings} />
      <PrikazList title={t.sheetAppendices} label={APPENDIX_LABEL} items={prikazi.appendices} onJump={onJump} pageOf={itemPage} onSettings={onSettings} />
      <PrikazList title={t.sheetFormulas} label={t.sheetFormula} items={prikazi.formulas} onJump={onJump} pageOf={itemPage} onSettings={onSettings} />
      <IndexList entries={prikazi.index ?? []} onJump={onJump} pageOf={itemPage} onSettings={onSettings} />
    </nav>
    {/* The contents is a page of its own on the paged sheet; the gap after it is drawn only there. */}
    <PageBand label={String(band?.toc ?? "")} align={band?.align} />
    </>
  );
}

/** The box on the sheet, shown only while "Sadržaj na listu" is on for this person and work. */
export function SheetToc({ editor, scope, documentId }: { editor: TocEditor | null; scope: string; documentId: string }) {
  const key = sheetTocKey(scope, documentId);
  const on = useSyncExternalStore(subscribeSheetToc, () => readSheetToc(key), () => false);
  const depth = useSyncExternalStore(subscribeSheetToc, () => readTocDepth(key), () => 3 as const);
  const [refreshed, setRefreshed] = useState(0);
  const [menu, setMenu] = useState<{ list: "toc" | "prikazi"; at: { x: number; y: number } } | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  useEscLayer(menu !== null, closeMenu);
  const store = useMemo(() => createTocStore(on ? editor : null), [editor, on, refreshed]);
  const toc = useSyncExternalStore(store.subscribe, store.getSnapshot, () => EMPTY_TOC);
  const { prikazi, placeOf } = usePrikazi(editor, on, refreshed);
  const { pageOf, headings, band } = usePages(on ? editor : null, refreshed);
  if (!on) return null;
  const jump = (pos: number) => {
    if (!editor || editor.isDestroyed) return;
    const at = Math.min(placeOf(pos), editor.state.doc.content.size);
    // A place of the index is a word in the text, not a block.
    const chain = editor.state.doc.resolve(at).parent.isTextblock ? editor.chain().setTextSelection(at) : editor.chain().setNodeSelection(at);
    chain.scrollIntoView().focus().run();
  };
  // Pagination may finish before the delayed list refresh. Use the same mapped position as a jump.
  const entries: MenuEntry[] = [
    ...(menu?.list === "toc" ? [{ kind: "heading", label: t.depth } as const,
      ...([1, 2, 3] as const).map((level) => ({ kind: "item", id: `depth${level}`, label: t.depthTo(level), checked: depth === level }) as const),
      { kind: "separator" } as const] : []),
    { kind: "item", id: "refresh", label: t.refresh },
    { kind: "item", id: "hide", label: t.hide },
  ];
  const choose = (id: string) => {
    if (id === "refresh") setRefreshed((n) => n + 1);
    else if (id === "hide") setSheetToc(key, false);
    else setTocDepth(key, Number(id.slice("depth".length)) as TocDepth);
  };
  return <>
    <SheetTocBox depth={depth} onSettings={(list, at) => setMenu({ list, at })} itemPage={(pos) => pageOf(placeOf(pos))} band={band} lines={toc.entries} prikazi={prikazi} onJump={jump} pageOf={pageOf} headingAt={(k) => headings.get(k)}
    onSelect={(heading) => { if (editor) goToHeading(editor, heading); }} />
    {/* Outside the sheet: inside it the menu would take the paper's colours and type. */}
    {createPortal(<ContextMenu anchor={menu?.at ?? null} entries={menu ? entries : []} label={t.settingsLabel} onSelect={choose} onClose={closeMenu} />, document.body)}
  </>;
}
