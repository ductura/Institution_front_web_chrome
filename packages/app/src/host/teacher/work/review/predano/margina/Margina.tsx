"use client";

// P1 (margina): everything that opens from a paragraph of a submitted work, as in dist/predaja/reader.js:
// the menu over a selected text, the pin in the margin, the "uz tekst" list, the add/edit dialog with the three
// kinds of note, the erase confirmation, the paragraph picker and the marks in the text. Saving goes only through
// the props: with no `onSave` nothing that would write is drawn.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";

import { Glyph, type GlyphName } from "./icons";
import styles from "./margina.module.css";
import { marginaMessages as t } from "./messages.hr";
import {
  NOTE_MAX, NOTE_TYPES, commentsAt, notesAt, pickOrder, pinOf, placesOf, quoted, savable, segmentsOf, validAnchor, wholeParagraph,
  type Anchor, type MarginBlock, type MarginComment, type MarginNote, type NoteDraft, type NoteType, type SaveResult,
} from "./model";
import { PaketDialog } from "./PaketDialog";

export type MarginaProps = {
  /** The submitted version shown; every anchor belongs to it. */
  readonly version: number;
  readonly blocks: readonly MarginBlock[];
  /** The teacher's own notes of this version (private, questions, feedback). */
  readonly notes: readonly MarginNote[];
  /** The conversation threads of the student's work, already mapped to the margin's shape. */
  readonly comments: readonly MarginComment[];
  /** The chapter open in the reader: its paragraphs come first in "Odaberi odlomak". */
  readonly activeSection?: number;
  /** The place the reader was sent to; it is drawn as a highlight in its paragraph. */
  readonly focus?: Anchor | null;
  /** Saves a new or changed note on the server. Absent: the margin is read-only and draws no add or edit control. */
  readonly onSave?: (draft: NoteDraft) => Promise<SaveResult>;
  /** Deletes a note on the server. Absent: no erase control. */
  readonly onDelete?: (id: string) => Promise<boolean>;
  /** Scrolls to and highlights a place in the text ("U radu"). */
  readonly onLocate?: (anchor: Anchor) => void;
  readonly children: ReactNode;
};

type Edit = { readonly anchor: Anchor; readonly type: NoteType; readonly text: string; readonly id: string | null };
type View = { readonly kind: "at"; readonly block: string } | { readonly kind: "pick" } | ({ readonly kind: "edit" } & Edit) | ({ readonly kind: "erase" } & Edit);

type Api = {
  readonly version: number; readonly blocks: readonly MarginBlock[]; readonly notes: readonly MarginNote[]; readonly comments: readonly MarginComment[];
  readonly focus: Anchor | null; readonly canWrite: boolean;
  openBlock(block: string): void; openPicker(): void; editNote(id: string): void; locate(anchor: Anchor): void;
};
const Context = createContext<Api | null>(null);

/** Hook for the shell's side panels (P0 wires them): open a paragraph, the picker or one note. */
export function useMargina(): Pick<Api, "openBlock" | "openPicker" | "editNote" | "canWrite"> | null {
  const api = useContext(Context);
  return api ? { openBlock: api.openBlock, openPicker: api.openPicker, editNote: api.editNote, canWrite: api.canWrite } : null;
}

const nameOf = (b: MarginBlock | undefined): string => (b ? t.paragraphName(b.chapter, b.position) : "");
const TYPE_ICON: Record<NoteType, GlyphName> = { personal: "lock", question: "speech", feedback: "feather" };
const FLOAT_H = 44;

type FloatState = { readonly anchor: Anchor; readonly top: number; readonly left: number };

export function Margina(props: MarginaProps): ReactElement {
  const { version, blocks, notes, comments, activeSection, focus = null, onSave, onDelete, onLocate, children } = props;
  const [view, setView] = useState<View | null>(null);
  const [floatAt, setFloatAt] = useState<FloatState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const canWrite = onSave !== undefined;
  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;
  const versionRef = useRef(version);
  versionRef.current = version;

  const close = useCallback(() => { setView(null); setError(null); }, []);
  const locate = useCallback((anchor: Anchor) => { onLocate?.(anchor); }, [onLocate]);

  // The menu over a selected text.
  useEffect(() => {
    if (!canWrite) return undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const hide = (): void => setFloatAt(null);
    const read = (): void => {
      const selection = window.getSelection();
      if (!selection || selection.rangeCount === 0 || selection.isCollapsed) { hide(); return; }
      const range = selection.getRangeAt(0);
      const node = range.commonAncestorContainer;
      const element = node instanceof Element ? node : node.parentElement;
      const p = element?.closest<HTMLElement>("[data-p]");
      if (!p || !p.contains(range.startContainer) || !p.contains(range.endContainer)) { hide(); return; }
      const prefix = document.createRange();
      prefix.selectNodeContents(p);
      prefix.setEnd(range.startContainer, range.startOffset);
      const start = prefix.toString().length;
      const anchor = quoted(blocksRef.current, p.dataset.p ?? "", versionRef.current, start, start + range.toString().length);
      if (!anchor) { hide(); return; }
      const rect = typeof range.getBoundingClientRect === "function" ? range.getBoundingClientRect() : null;
      const top = rect ? (rect.top - FLOAT_H - 9 < 58 ? rect.bottom + 9 : rect.top - FLOAT_H - 9) : 80;
      const centre = rect ? rect.left + rect.width / 2 : 120;
      setFloatAt({ anchor, top, left: Math.max(8, Math.min(centre - 120, window.innerWidth - 248)) });
    };
    const onChange = (): void => { clearTimeout(timer); timer = setTimeout(read, 180); };
    const onUp = (): void => { requestAnimationFrame(read); };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape" && floatAtRef.current) { hide(); window.getSelection()?.removeAllRanges(); }
    };
    document.addEventListener("selectionchange", onChange);
    document.addEventListener("pointerup", onUp);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", onChange);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, [canWrite]);
  const floatAtRef = useRef<FloatState | null>(null);
  floatAtRef.current = floatAt;

  useEffect(() => {
    if (notice === null) return undefined;
    const timer = setTimeout(() => setNotice(null), 4200);
    return () => clearTimeout(timer);
  }, [notice]);

  const startEdit = useCallback((anchor: Anchor, type: NoteType, text = "", id: string | null = null) => {
    setError(null);
    setView({ kind: "edit", anchor, type, text, id });
  }, []);

  const api = useMemo<Api>(() => ({
    version, blocks, notes, comments, focus, canWrite,
    openBlock: (block) => {
      const has = notesAt(notes, block, version).length + commentsAt(comments, blocks, block, version).length > 0;
      if (has) { setView({ kind: "at", block }); return; }
      if (!canWrite) return;
      const whole = wholeParagraph(blocks, block, version);
      if (whole) startEdit(whole, "personal");
    },
    openPicker: () => { if (canWrite) setView({ kind: "pick" }); },
    editNote: (id) => {
      const note = notes.find((n) => n.id === id);
      if (note && canWrite) startEdit(note, note.type, note.text, note.id);
    },
    locate,
  }), [version, blocks, notes, comments, focus, canWrite, locate, startEdit]);

  const draftOf = (edit: Edit): NoteDraft => ({ ...edit.anchor, id: edit.id, type: edit.type, text: edit.text.trim() });

  const save = async (edit: Edit): Promise<void> => {
    if (!onSave || busy || !savable(edit, edit.anchor, blocks)) return;
    setBusy(true); setError(null);
    let result: SaveResult;
    try { result = await onSave(draftOf(edit)); } catch { result = { ok: false }; }
    setBusy(false);
    if (!result.ok) { setError(t.saveFailed); return; }
    setView(null); setFloatAt(null);
    window.getSelection()?.removeAllRanges();
    setNotice(edit.type === "personal" ? t.savedPersonal : t.savedDraft);
    locate(edit.anchor);
  };

  const erase = async (edit: Edit): Promise<void> => {
    if (!onDelete || edit.id === null || busy) return;
    setBusy(true); setError(null);
    let ok = false;
    try { ok = await onDelete(edit.id); } catch { ok = false; }
    setBusy(false);
    if (!ok) { setError(t.deleteFailed); return; }
    setView(null);
    setNotice(t.deleted);
  };

  return (
    <Context.Provider value={api}>
      {children}
      {floatAt && canWrite ? (
        <div className={styles.float} role="toolbar" aria-label={t.floatLabel} style={{ top: floatAt.top, left: floatAt.left }} onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()}>
          {NOTE_TYPES.map((type) => (
            <button key={type} type="button" data-act={`sel:${type}`} onClick={() => { startEdit(floatAt.anchor, type); setFloatAt(null); }}>
              <Glyph name={TYPE_ICON[type]} />{t.floatNames[type]}
            </button>
          ))}
        </div>
      ) : null}
      {notice ? <div className={styles.notice} role="status">{notice}</div> : null}
      {view?.kind === "at" ? (
        <AtDialog block={view.block} api={api} onClose={close}
          onEdit={(id) => api.editNote(id)}
          onAdd={() => { const whole = wholeParagraph(blocks, view.block, version); if (whole) startEdit(whole, "personal"); }}
          onLocate={(anchor) => { close(); locate(anchor); }} />
      ) : null}
      {view?.kind === "pick" ? (
        <PaketDialog title={t.pickTitle} size="wide" onClose={close}>
          <div className={styles.picker}>
            {pickOrder(blocks, activeSection).map((b) => (
              <button key={b.id} type="button" className={styles.pick} data-act={`note:${b.id}`} onClick={() => { const whole = wholeParagraph(blocks, b.id, version); if (whole) startEdit(whole, "personal"); }}>
                <strong>{b.chapter}</strong><span>{b.text}</span>
              </button>
            ))}
            {blocks.every((b) => b.text.trim() === "") ? <p className={styles.none}>{t.pickEmpty}</p> : null}
          </div>
        </PaketDialog>
      ) : null}
      {view?.kind === "edit" ? (
        <EditDialog edit={view} blocks={blocks} busy={busy} error={error} canErase={onDelete !== undefined}
          onChange={(next) => setView({ kind: "edit", ...next })}
          onSave={() => void save(view)} onClose={close}
          onErase={() => { setError(null); setView({ kind: "erase", anchor: view.anchor, type: view.type, text: view.text, id: view.id }); }} />
      ) : null}
      {view?.kind === "erase" ? (
        <PaketDialog title={t.eraseTitle} onClose={close}
          footer={<>
            <button type="button" className={styles.soft} disabled={busy} onClick={() => setView({ kind: "edit", anchor: view.anchor, type: view.type, text: view.text, id: view.id })}>{t.cancel}</button>
            <button type="button" className={styles.primary} data-first disabled={busy} onClick={() => void erase(view)}><Glyph name="trash" />{t.eraseNow}</button>
          </>}>
          <p>{t.eraseBody}</p>
          {error ? <p className={styles.error} role="alert">{error}</p> : null}
        </PaketDialog>
      ) : null}
    </Context.Provider>
  );
}

function EditDialog({ edit, blocks, busy, error, canErase, onChange, onSave, onClose, onErase }: {
  readonly edit: Edit; readonly blocks: readonly MarginBlock[]; readonly busy: boolean; readonly error: string | null; readonly canErase: boolean;
  readonly onChange: (next: Edit) => void; readonly onSave: () => void; readonly onClose: () => void; readonly onErase: () => void;
}): ReactElement {
  const block = blocks.find((b) => b.id === edit.anchor.block);
  const ready = savable(edit, edit.anchor, blocks);
  const tooLong = edit.text.length > NOTE_MAX;
  return (
    <PaketDialog title={edit.id === null ? t.addTitle : t.editTitle} size="wide" onClose={onClose}
      footer={<>
        {edit.id !== null && canErase ? (
          <button type="button" className={`${styles.quiet} ${styles.left}`} disabled={busy} onClick={onErase}><Glyph name="trash" />{t.deleteNote}</button>
        ) : null}
        <button type="button" className={styles.soft} disabled={busy} onClick={onClose}>{t.cancel}</button>
        <button type="button" className={styles.primary} disabled={!ready || busy} onClick={onSave}><Glyph name="check" />{busy ? t.saving : t.save}</button>
      </>}>
      <p className={styles.caption}>{t.versionCaption(nameOf(block), edit.anchor.version)}</p>
      <blockquote className={styles.quote}>{edit.anchor.quote}</blockquote>
      <div className={styles.types} role="group">
        {NOTE_TYPES.map((type) => (
          <button key={type} type="button" className={styles.type} aria-pressed={edit.type === type} onClick={() => onChange({ ...edit, type })}>
            <Glyph name={TYPE_ICON[type]} />{t.noteTypes[type]}
          </button>
        ))}
      </div>
      <div className={styles.field}>
        <label htmlFor="margina-entry">{t.fieldLabel[edit.type]}</label>
        <textarea id="margina-entry" data-first rows={4} maxLength={NOTE_MAX} placeholder={t.placeholder} value={edit.text}
          onChange={(e) => onChange({ ...edit, text: e.target.value })}
          onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); onSave(); } }} />
        <p className={styles.hint}>{t.fieldHint[edit.type]}</p>
        {tooLong ? <p className={styles.error}>{t.tooLong(NOTE_MAX)}</p> : null}
        {error ? <p className={styles.error} role="alert">{error}</p> : null}
      </div>
    </PaketDialog>
  );
}

function AtDialog({ block, api, onClose, onEdit, onAdd, onLocate }: {
  readonly block: string; readonly api: Api; readonly onClose: () => void;
  readonly onEdit: (id: string) => void; readonly onAdd: () => void; readonly onLocate: (anchor: Anchor) => void;
}): ReactElement {
  const b = api.blocks.find((x) => x.id === block);
  const here = notesAt(api.notes, block, api.version);
  const threads = commentsAt(api.comments, api.blocks, block, api.version);
  const whole = wholeParagraph(api.blocks, block, api.version);
  return (
    <PaketDialog title={t.atTitle(b?.chapter ?? "")} size="wide" onClose={onClose}
      footer={<>
        {whole ? <button type="button" className={styles.soft} onClick={() => onLocate(whole)}><Glyph name="scan" />{t.inWork}</button> : null}
        {api.canWrite ? <button type="button" className={styles.primary} data-first onClick={onAdd}><Glyph name="plus" />{t.addNote}</button> : null}
      </>}>
      {here.map((n) => <NoteRecord key={n.id} note={n} chapter={b?.chapter ?? ""} onEdit={api.canWrite ? onEdit : undefined} onLocate={onLocate} />)}
      {threads.map((c) => <CommentRecord key={c.id} comment={c} chapter={b?.chapter ?? ""} onLocate={onLocate} />)}
    </PaketDialog>
  );
}

/** One of the teacher's notes as a record (also used by the shell's "Bilješke" panel). */
export function NoteRecord({ note, chapter, onEdit, onLocate }: {
  readonly note: MarginNote; readonly chapter: string; readonly onEdit?: (id: string) => void; readonly onLocate: (anchor: Anchor) => void;
}): ReactElement {
  return (
    <section className={styles.record}>
      <div className={styles.recordTop}>
        <span className={styles.tag}><Glyph name={TYPE_ICON[note.type]} size={15} />{t.noteTypes[note.type]}</span>
        {onEdit ? <button type="button" className={styles.iconBtn} aria-label={t.editNote} data-act={`edit:${note.id}`} onClick={() => onEdit(note.id)}><Glyph name="pencil" size={16} /></button> : null}
      </div>
      <button type="button" className={styles.quote} data-act={`locate:${note.id}`} onClick={() => onLocate(note)}>{note.quote}</button>
      <p>{lines(note.text)}</p>
      <div className={styles.recordFoot}><span>{chapter}</span>
        <button type="button" className={styles.link} onClick={() => onLocate(note)}><Glyph name="scan" size={15} />{t.inWork}</button></div>
    </section>
  );
}

/** One comment thread as a record (also used by the shell's "Komentari" panel). */
export function CommentRecord({ comment, chapter, onLocate }: {
  readonly comment: MarginComment; readonly chapter: string; readonly onLocate: (anchor: Anchor) => void;
}): ReactElement {
  return (
    <section className={styles.record}>
      <div className={styles.recordTop}>
        <span className={styles.tag}><Glyph name={comment.resolved ? "checks" : "voice"} size={15} />{chapter}</span>
        <span className={styles.caption}>{comment.resolved ? t.resolved : t.open}</span>
      </div>
      <button type="button" className={styles.quote} data-act={`remark:${comment.id}`} onClick={() => onLocate(comment)}>{comment.quote}</button>
      <p>{lines(comment.body)}</p>
      {(comment.replies ?? []).map((r, i) => <p key={i} className={styles.reply}><b>{r.role === "student" ? t.student : t.teacher}</b>{lines(r.text)}</p>)}
      <div className={styles.recordFoot}>
        <button type="button" className={styles.link} onClick={() => onLocate(placesOf(comment)[0] ?? comment)}><Glyph name="scan" size={15} />{t.inWork}</button>
        {comment.href ? <a href={comment.href}><Glyph name="talk" size={15} />{t.conversation}</a> : null}
      </div>
    </section>
  );
}

function lines(text: string): ReactNode {
  return text.split("\n").flatMap((line, i) => (i === 0 ? [line] : [<br key={i} />, line]));
}

/** A paragraph of the reader: its text with the marks of the notes, and the pin in the margin. */
export function MarginParagraph({ block, targeted = false }: { readonly block: MarginBlock; readonly targeted?: boolean }): ReactElement {
  const api = useContext(Context);
  const mine = api ? notesAt(api.notes, block.id, api.version) : [];
  const voices = api ? commentsAt(api.comments, api.blocks, block.id, api.version).length : 0;
  const pin = pinOf(mine.length, voices);
  const focus = api?.focus && api.focus.block === block.id ? api.focus : null;
  const segments = api ? segmentsOf(block.text, mine, api.blocks, focus) : [{ text: block.text, kind: "plain" as const }];
  const name = nameOf(block);
  const showPin = api !== null && (pin.kind !== "empty" || api.canWrite);
  const glyph: GlyphName = pin.kind === "note" ? "notebook" : pin.kind === "voice" ? "voice" : "plus";
  return (
    <div className={`${styles.para} ${targeted ? styles.targeted : ""}`} id={`para-${block.id}`}>
      <p data-p={block.id}>
        {segments.map((s, i) => s.kind === "plain" ? s.text
          : s.kind === "hit" ? <mark key={i} className={styles.hit}>{s.text}</mark>
          : <mark key={i} data-note={s.noteId} className={`${styles.mark} ${styles[s.kind]}`}
              onClick={() => { if (window.getSelection()?.isCollapsed !== false && s.noteId) api?.editNote(s.noteId); }}>{s.text}</mark>)}
      </p>
      {showPin ? (
        <div className={styles.margin}>
          <button type="button" className={`${styles.pin} ${styles[pin.kind]}`} data-act={`at:${block.id}`}
            aria-label={pin.kind === "empty" ? t.pinAdd(name) : t.pinOpen(name)} title={pin.kind === "empty" ? t.pinAdd(name) : t.pinOpen(name)}
            onClick={() => api?.openBlock(block.id)}>
            <Glyph name={glyph} size={16} />
            {pin.count > 1 ? <span className={styles.count}>{t.pinCount(pin.count)}</span> : null}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export { validAnchor };
