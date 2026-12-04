"use client";

// ED-71: "Sadržaj na listu" (prototype features.js `#toc .tocbox`): when the
// person turns it on in Prikaz, the table of contents stands on the sheet above
// the text. It is drawn from the one chapter projection (createTocStore), so
// its numbers are those of the left panel and the export; a line jumps to its
// heading. It is not part of the text: nothing here edits the work.
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

import { createTocStore, EMPTY_TOC, goToHeading, type TocEditor } from "../../../../../editor-core/src/outline/index.ts";

import { PageBand } from "../paged/PageBand";
import { tocHr as t } from "./messages.hr";
import { readSheetToc, sheetTocKey, subscribeSheetToc } from "./sheet-toc";
import styles from "./SheetToc.module.css";

export type SheetTocLine = { readonly key: string; readonly number: string; readonly title: string; readonly level: number };
/** A table or figure on the sheet (prototype `d.prikazi`): its place in the text, its number of its kind and its title. */
export type SheetTocPrikaz = { readonly pos: number; readonly n: number; readonly title: string };
export type SheetTocPrikazi = {
  readonly tables: readonly SheetTocPrikaz[];
  readonly figures: readonly SheetTocPrikaz[];
  /** Code listings (prototype stem.js 137, "Popis ispisa" under the other lists): every code block, numbered. */
  readonly listings: readonly SheetTocPrikaz[];
};
const NO_PRIKAZI: SheetTocPrikazi = { tables: [], figures: [], listings: [] };

type PrikazDoc = { descendants: (visit: (node: { type: { name: string }; attrs: Record<string, unknown> }, pos: number) => boolean | void) => void };

/** The tables and figures of the text in their order, each numbered within its kind, as the prototype's
 *  "Popis tablica" and "Popis slika" (features.js 229) list them. */
export function sheetPrikazi(doc: PrikazDoc): SheetTocPrikazi {
  const tables: SheetTocPrikaz[] = [];
  const figures: SheetTocPrikaz[] = [];
  const listings: SheetTocPrikaz[] = [];
  doc.descendants((node, pos) => {
    const name = node.type.name;
    if (name === "codeBlock") {
      const caption = typeof node.attrs.caption === "string" ? node.attrs.caption.trim() : "";
      listings.push({ pos, n: listings.length + 1, title: caption });
      return false;
    }
    if (name !== "table" && name !== "image") return;
    const list = name === "table" ? tables : figures;
    const title = typeof node.attrs.title === "string" ? node.attrs.title.trim() : "";
    list.push({ pos, n: list.length + 1, title });
    return false;
  });
  return tables.length === 0 && figures.length === 0 && listings.length === 0 ? NO_PRIKAZI : { tables, figures, listings };
}

function samePrikazi(a: SheetTocPrikazi, b: SheetTocPrikazi): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** The tables and figures of the editor's text, read again after every change. */
function usePrikazi(editor: TocEditor | null): SheetTocPrikazi {
  const [prikazi, setPrikazi] = useState<SheetTocPrikazi>(NO_PRIKAZI);
  useEffect(() => {
    if (!editor || editor.isDestroyed) { setPrikazi(NO_PRIKAZI); return; }
    const read = () => {
      if (editor.isDestroyed) return;
      const next = sheetPrikazi(editor.state.doc as unknown as PrikazDoc);
      setPrikazi((old) => (samePrikazi(old, next) ? old : next));
    };
    read();
    editor.on("transaction", read);
    return () => { editor.off("transaction", read); };
  }, [editor]);
  return prikazi;
}

function PrikazList({ title, label, items, onJump }: { title: string; label: string; items: readonly SheetTocPrikaz[]; onJump: (pos: number) => void }) {
  if (items.length === 0) return null;
  return (
    <>
      <h2 className={styles.title}>{title}</h2>
      <ol className={styles.list}>
        {items.map((item) => (
          <li key={item.pos}>
            <button type="button" className={styles.line} onClick={() => onJump(item.pos)}>
              <span className={styles.text}>{label} {item.n}. {item.title === "" ? t.sheetPrikazUntitled : item.title}</span>
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}

/** The caption of the box (prototype `.tkind`): "{kind} · {institution}" as the prototype writes it (the editor follows the
 *  prototype, not DIZAJN-PRAVILA; Daniel 3. 12.), a part that is missing left out, null when both are. */
export function tocCaption(kind: string | undefined, institution: string | null): string | null {
  const parts = [kind, institution ?? undefined].filter((part): part is string => part !== undefined && part.trim() !== "");
  return parts.length === 0 ? null : parts.join(" · ");
}

/** "Literatura" (prototype `jumpBib`): the list of sources under the text, when the sheet shows it. */
function jumpToLiterature() {
  const bib = document.getElementById("bib");
  if (!bib) return;
  bib.scrollIntoView({ block: "start" });
  if (!bib.hasAttribute("tabindex")) bib.setAttribute("tabindex", "-1");
  bib.focus({ preventScroll: true });
}

/** The box itself, from its lines; `onSelect` gets the heading's block id. */
export function SheetTocBox({ lines, onSelect, caption = null, prikazi = NO_PRIKAZI, onJump = () => {} }: {
  lines: readonly SheetTocLine[]; onSelect: (key: string) => void; caption?: string | null; prikazi?: SheetTocPrikazi; onJump?: (pos: number) => void;
}) {
  return (
    <>
    <nav className={styles.box} aria-label={t.sheetLabel} data-sheet-toc="">
      {caption === null ? null : <p className={styles.tkind}>{caption}</p>}
      <h2 className={styles.title}>{t.sheetTitle}</h2>
      {lines.length === 0 ? <p className={styles.note}>{t.sheetEmpty}</p> : (
        <ol className={styles.list}>
          {lines.map((line) => (
            <li key={line.key}>
              <button type="button" className={`${styles.line} ${line.level >= 3 ? styles.l3 : line.level === 2 ? styles.l2 : ""}`}
                onClick={() => onSelect(line.key)}>
                <span className={styles.number}>{line.number}.</span>
                <span className={styles.text}>{line.title === "" ? t.untitled : line.title}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
      <button type="button" className={styles.line} onClick={jumpToLiterature}><span className={styles.text}>{t.sheetLiterature}</span></button>
      <PrikazList title={t.sheetTables} label={t.sheetTable} items={prikazi.tables} onJump={onJump} />
      <PrikazList title={t.sheetFigures} label={t.sheetFigure} items={prikazi.figures} onJump={onJump} />
      <PrikazList title={t.sheetListings} label={t.sheetListing} items={prikazi.listings} onJump={onJump} />
      <p className={styles.note}>{t.sheetNote}</p>
    </nav>
    {/* The contents is a page of its own on the paged sheet; the gap after it is drawn only there. */}
    <PageBand />
    </>
  );
}

/** The box on the sheet, shown only while "Sadržaj na listu" is on for this person and work. */
export function SheetToc({ editor, scope, documentId, caption = null }: { editor: TocEditor | null; scope: string; documentId: string; caption?: string | null }) {
  const key = sheetTocKey(scope, documentId);
  const on = useSyncExternalStore(subscribeSheetToc, () => readSheetToc(key), () => false);
  const store = useMemo(() => createTocStore(on ? editor : null), [editor, on]);
  const toc = useSyncExternalStore(store.subscribe, store.getSnapshot, () => EMPTY_TOC);
  const prikazi = usePrikazi(on ? editor : null);
  if (!on) return null;
  const jump = (pos: number) => {
    if (!editor || editor.isDestroyed) return;
    editor.chain().setNodeSelection(Math.min(pos, editor.state.doc.content.size)).scrollIntoView().focus().run();
  };
  return <SheetTocBox caption={caption} lines={toc.entries} prikazi={prikazi} onJump={jump} onSelect={(heading) => { if (editor) goToHeading(editor, heading); }} />;
}
