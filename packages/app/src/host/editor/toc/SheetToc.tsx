"use client";

// ED-71: "Sadržaj na listu" (prototype features.js `#toc .tocbox`): when the
// person turns it on in Prikaz, the table of contents stands on the sheet above
// the text. It is drawn from the one chapter projection (createTocStore), so
// its numbers are those of the left panel and the export; a line jumps to its
// heading. It is not part of the text: nothing here edits the work.
import { useMemo, useSyncExternalStore } from "react";

import { createTocStore, EMPTY_TOC, goToHeading, type TocEditor } from "../../../../../editor-core/src/outline/index.ts";

import { PageBand } from "../paged/PageBand";
import { tocHr as t } from "./messages.hr";
import { readSheetToc, sheetTocKey, subscribeSheetToc } from "./sheet-toc";
import styles from "./SheetToc.module.css";

export type SheetTocLine = { readonly key: string; readonly number: string; readonly title: string; readonly level: number };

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
export function SheetTocBox({ lines, onSelect, caption = null }: { lines: readonly SheetTocLine[]; onSelect: (key: string) => void; caption?: string | null }) {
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
  if (!on) return null;
  return <SheetTocBox caption={caption} lines={toc.entries} onSelect={(heading) => { if (editor) goToHeading(editor, heading); }} />;
}
