"use client";

// ED-CIJELI (prototype app.js `#bib`, features.js `#fnlist`, index.html:73-77): the list of literature and, in the
// footnote system, the notes stand on the sheet under the text. Display only: both are derived from the document
// each time (styledLiterature, footnoteList), never stored, and nothing here edits the work. The rail card
// (StudentBibliographyHost) keeps its own copy for the sources work.
import { useEffect, useMemo, useState } from "react";

import { afterTyping } from "../../../../../../../src/components/editor/use-editor-read.ts";
import { citationStyleText } from "../../citation-styles/messages.hr";
import { styleNameOf } from "../../citation-styles/catalog";
import { useInstitutionStyle } from "../../citation-styles/use-institution-style";
import { useStudentToast } from "../../../student/toast/StudentToasts";
import { SOURCE_PLACED } from "../../sources-mention/new-source-request";
import type { FootnoteNote } from "../../../../../../editor-core/src/document/citation/index.ts";
import { footnoteWords, type FootnoteLike } from "../../../../../../editor-core/src/document/citation/footnote-words.ts";
import { citationLabel } from "@/lib/document/citation-label";
import { returnToNote, stopReturningToNote } from "./note-return";
import { footnoteList, type FootnoteList } from "./footnote-list";
import { bibliographyStudentHr as t } from "./messages.hr";
import styles from "./SheetLiterature.module.css";
import { defaultEffectiveStyle, effectiveStyle, sheetEntries, styledLiterature, type EffectiveStyle, type SheetEntry } from "./styled-entries";

/** What the sheet needs of the editor: its document as JSON and its changes. */
export type LiteratureEditor = {
  readonly view?: { readonly dom: HTMLElement };
  readonly isDestroyed?: boolean;
  readonly state: { readonly doc: { toJSON(): unknown } };
  on(event: "transaction", listener: () => void): unknown;
  off(event: "transaction", listener: () => void): unknown;
};

/** "Literatura": one hanging-indent line per cited source, or the sentence that the list builds itself. */
export function SheetBibliographyBox({ entries, styleName, unavailable = null, placed = null }: { entries: readonly SheetEntry[]; styleName: string; /** The source added just now, marked for a moment. */ placed?: string | null; /** Why the institution's style is not the one shown, or null. */ unavailable?: string | null }) {
  const numbered = entries.some((entry) => entry.number !== undefined);
  return (
    // tabIndex -1: "Pokaži popis na papiru" (ED-OGL-7) moves the focus here, not to the page.
    <section id="bib" className={styles.bib} aria-label={t.sheetTitle} data-sheet-bibliography="" tabIndex={-1}>
      <h2>{t.sheetTitle}</h2>
      {entries.length === 0
        ? <p className={styles.note}>{t.sheetEmpty}</p>
        : entries.map((entry) => <p key={entry.sourceId} className={styles.entry}
          data-uncited={entry.uncited} data-placed={entry.sourceId === placed || undefined}>{entry.text}{entry.uncited && <small> ({t.sheetUncited})</small>}</p>)}
      <p className={styles.note}>{unavailable === null ? t.sheetNote(styleName, numbered) : t.sheetNoteWithout(unavailable)}</p>
    </section>
  );
}

/** The notes of the footnote system, "1 Autor, Naslov, str. 3."; nothing when there are none. */
type Jump = (number: number, total: number) => boolean;
export function SheetFootnotesBox({ list, jump }: { list: FootnoteList; jump?: Jump | undefined }) {
  const [failed, setFailed] = useState<FootnoteList | null>(null);
  if (list.kind !== "notes" || list.notes.length === 0) return null;
  return (
    <div id="fnlist" className={styles.fnl} role="group" aria-label={t.sheetNotesLabel} data-sheet-footnotes="">
      {list.notes.map((note) => <p key={note.number}>
        {jump ? <button type="button" className={styles.returnNote} title={t.returnNote(note.number)}
          aria-label={t.returnNote(note.number)} onClick={() => setFailed(jump(note.number, list.notes.length) ? null : list)}>
          <sup>{note.number}</sup>
        </button> : <sup>{note.number}</sup>} {note.text}
      </p>)}
      {failed === list && <p role="status">{t.noteChanged}</p>}
    </div>
  );
}

function snapshot(editor: LiteratureEditor | null) {
  const doc = editor && !editor.isDestroyed ? editor.state.doc : null;
  return { doc, json: doc?.toJSON() ?? null };
}

function useDocumentJson(editor: LiteratureEditor | null) {
  const [current, setCurrent] = useState(() => snapshot(editor));
  useEffect(() => {
    if (editor === null) return;
    const sync = () => setCurrent(snapshot(editor));
    // The whole work is serialised for the list: once typing pauses, not after every letter (Daniel 7. 12.).
    const reads = afterTyping(sync);
    sync();
    // Loading a stored document suppresses Tiptap's update. Observe the
    // document identity so selection-only transactions never serialise it.
    let previous = editor.state.doc;
    const changed = () => {
      if (editor.isDestroyed || previous === editor.state.doc) return;
      previous = editor.state.doc;
      reads.textChanged();
    };
    const root = editor.view?.dom;
    editor.on("transaction", changed);
    return () => {
      editor.off("transaction", changed);
      reads.cancel();
      if (root) stopReturningToNote(root);
    };
  }, [editor]);
  // `selector`: the marks the shown list numbers; without it, the citations and notes of the footnote system.
  const jump = (number: number, total: number, selector?: string) => {
    if (!editor || editor.isDestroyed || editor.state.doc !== current.doc || !editor.view) return false;
    return returnToNote(editor.view.dom, number, total, selector);
  };
  return { json: current.json, jump };
}

/** The plain notes ("footnote" nodes with their own text) in document order, numbered from 1; a citation inside one is printed in its place. */
export function plainFootnoteList(json: unknown): FootnoteList {
  const notes: FootnoteNote[] = [];
  const sources = (json as { attrs?: { sources?: unknown[] } } | null)?.attrs?.sources ?? [];
  const walk = (node: unknown): void => {
    if (node === null || typeof node !== "object") return;
    const n = node as { type?: unknown; attrs?: FootnoteLike; content?: unknown };
    if (n.type === "footnote" && typeof n.attrs?.text === "string") {
      const words = footnoteWords(n.attrs, (cited) => citationLabel(cited, sources));
      if (words.trim() !== "") notes.push({ number: notes.length + 1, kind: "plain", text: words });
    }
    if (Array.isArray(n.content)) n.content.forEach(walk);
  };
  walk(json);
  return { kind: "notes", notes };
}

/** How long a source stays marked in the list after it was added. */
const PLACED_MS = 6000;

/** ED-POB-106: the source just added, once the list shows it; its place is also said, as the list is below the text. */
function usePlaced(entries: readonly SheetEntry[], readOnly: boolean): string | null {
  const toast = useStudentToast();
  const [asked, setAsked] = useState<string | null>(null);
  const [placed, setPlaced] = useState<string | null>(null);
  useEffect(() => {
    if (readOnly) return;
    const take = (event: Event) => setAsked((event as CustomEvent<string>).detail);
    document.addEventListener(SOURCE_PLACED, take);
    return () => document.removeEventListener(SOURCE_PLACED, take);
  }, [readOnly]);
  useEffect(() => {
    const index = asked === null ? -1 : entries.findIndex((entry) => entry.sourceId === asked);
    if (index < 0) return;
    setPlaced(asked);
    setAsked(null);
    toast(t.sheetPlaced(index + 1, entries.length));
  }, [asked, entries, toast]);
  useEffect(() => {
    if (placed === null) return;
    const timer = setTimeout(() => setPlaced(null), PLACED_MS);
    return () => clearTimeout(timer);
  }, [placed]);
  return placed;
}

/** The pure part: the style in use and the document in, the two boxes out. The work's own notes stand on the sheet in every style; only the footnote system adds its notes of the citations. */
export function SheetLiteratureView({ json, shown, jump, readOnly = false }: { json: unknown; jump?: (number: number, total: number, selector?: string) => boolean; shown: EffectiveStyle; readOnly?: boolean }) {
  const out = useMemo(() => styledLiterature(json as Parameters<typeof styledLiterature>[0], shown.style), [json, shown.style]);
  // A submitted work shows what was handed in: only the cited sources.
  const entries = useMemo(() => (readOnly ? out.entries : sheetEntries(json as Parameters<typeof styledLiterature>[0], shown.style, out)), [json, shown.style, out, readOnly]);
  const placed = usePlaced(entries, readOnly);
  const notes = useMemo(
    () => (shown.footnote ? footnoteList(json, shown.style) : plainFootnoteList(json)),
    [json, shown.footnote, shown.style],
  );
  // Outside the footnote system a citation stands in the text and takes no number of a note.
  const back: Jump | undefined = jump && (shown.footnote ? jump : (number, total) => jump(number, total, "span[data-footnote]"));
  const styleName = out.basic ? "Osnovni prikaz izvora" : shown.footnote ? citationStyleText.footnoteName : styleNameOf(shown.id);
  return <>
    <SheetFootnotesBox list={notes} jump={readOnly ? undefined : back} />
    <SheetBibliographyBox entries={entries} placed={placed} styleName={styleName} unavailable={shown.footnote ? null : shown.note} />
  </>;
}

function Live({ editor, assignmentId, readOnly }: { editor: LiteratureEditor; assignmentId: string; readOnly: boolean }) {
  const snapshotProps = useDocumentJson(editor);
  const read = useInstitutionStyle(assignmentId);
  return <SheetLiteratureView {...snapshotProps} shown={effectiveStyle(read)} readOnly={readOnly} />;
}

function Plain({ editor, shown, readOnly }: { editor: LiteratureEditor; shown: EffectiveStyle; readOnly: boolean }) {
  return <SheetLiteratureView {...useDocumentJson(editor)} shown={shown} readOnly={readOnly} />;
}

/** The list and the notes on the sheet; without an assignment the default FPZG style is used and nothing is read. `shown` is the style of a submission (D-332) and replaces both. */
export function SheetLiterature({ editor, assignmentId, shown, readOnly = false }: { editor: LiteratureEditor | null; assignmentId?: string; shown?: EffectiveStyle; readOnly?: boolean }) {
  if (editor === null) return null;
  return shown !== undefined || assignmentId === undefined ? <Plain editor={editor} shown={shown ?? defaultEffectiveStyle()} readOnly={readOnly} /> : <Live editor={editor} assignmentId={assignmentId} readOnly={readOnly} />;
}
