"use client";

// WEB-2129 (par-e-oznake): marks in the text, the gutter, "Na ovom mjestu", the
// legend (from the view menu) and the jump from a mark's popover. Rendered inside the LocalDocumentProvider
// (sessionControls of the work page), so it reads the live editor and only draws:
// decorations and an overlay, never a change of the document.
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button, Dialog, Popover, SearchableList } from "@ductura/ui";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { getMarkRange } from "@tiptap/core";
import { Plugin, PluginKey, type Transaction } from "@tiptap/pm/state";
import type { Node as PmNode } from "@tiptap/pm/model";

import { commentHighlightKey } from "../../../../../editor-core/src/editor/comment-anchor.ts";
import { useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { useEditorRead } from "../../../../../../src/components/editor/use-editor-read.ts";
import { useEscLayer } from "@/components/editor/esc-layers";
import { closeDrawer, requestPanel } from "../../../../../../src/components/editor/layout-prefs/open-panel.ts";
import { useDialogRequest } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { QUIET_SELECTION } from "../selection-bubble/bubble-model";
import { adviceRanges } from "../hints/HintsHost";
import { allPlaces, gutterDots, hasNext, holeRemoval, isUnsourced, nextPlace, placeFrom, placesAt, showGutter, type MarkKind, type Place } from "./marks-model";
import { marksHr as t } from "./messages.hr";
import styles from "./Marks.module.css";
import { cssZoomOf } from "@ductura/ui";
import { reportAlert } from "../../../../../../src/components/editor/layout-prefs/context-alerts.ts";
import { GHOST_KEY, ghostPlugin } from "./ghost";
import { VARIANT_DIFF_KEY, variantDiffPlugin } from "./variant-diff";
import { readGutter, watchGutter } from "./gutter-pref";
import { marksKey } from "../writing-view/marks";
import { WritingMarksLegend } from "../writing-view/WritingMarksLegend";
import { PAGED_KEY } from "../paged/paged-plugin";
import { pageStarts, readPageEstimate, watchPageEstimate } from "./page-estimate";
import { cardFits, requestCommentCard, requestCommentFocus } from "../comments/comment-card";
import { askSourceInstead, holeNeedsSource, holeSourceGroups, linkHoleToSource, sourcesOf } from "./hole-source";
import { canKeepHoleNote, clearHoleNote, hasHoleNotes, holeContext, holeMoves, isOpenableLink, moveHoleNotes, readHoleNote, saveHoleNote, type HoleNote } from "./hole-note";
import { citationRun, joinRun, orderRun, outOfOrder } from "../sources-mention/citation-run";
import { readRecent } from "../sources-mention/recent-sources";
import { requestNewSource } from "../sources-mention/new-source-request";
import { MarkPreview } from "./MarkPreview";
import { citationAtCursor, citeInner, linkedCiteAt, removeCitation, setCitationPage, setCitationSource, setCitationVia, showInLiterature, type CitePick } from "./cite-source";
import { listedSources } from "../sources-mention/mention-model";
import { fitsBesideText } from "./beside-text";
import { rememberCited } from "@/components/editor/citations/citation-recent";
import { applyLink, removeLinkAt } from "../link/link-commands";
import { LinkDialog } from "../link/LinkDialog";
import { LinkPop } from "../link/LinkPop";
import { linkHr } from "../link/messages.hr";
import { clickRect, type ClickRect } from "./click-rect";
import { plainSources, type PlainSources } from "./plain-source";

const NEED_ALERT = "marks-need-proof";

/**
 * A click on a comment alone in the text: up to 1160 px (panel drawer) its card (ED-98), wider the Komentari group of
 * the right panel with that comment in focus (ED-119, prototype app.js `.cmt`).
 */
export function openComment(pos: number, width = typeof window === "undefined" ? 0 : window.innerWidth): void {
  if (cardFits(width)) { requestCommentCard(pos); return; }
  requestPanel("comments");
  requestCommentFocus(pos);
}

/**
 * ED-CIJELI (r.519): advice sentences alone (one or several, e.g. an uncited claim that is also long) keep their
 * own popover (HintsHost), so MarksHost opens nothing for them; they are listed only beside other marks.
 */
export function marksForClick(at: Place[]): Place[] {
  return at.length > 0 && at.every((p) => p.level === 3) ? [] : at;
}

const KEY = new PluginKey<MarksState>("ductusMarks");
const CLASS: Partial<Record<MarkKind, string>> = { hole: styles.hole, plain: styles.plain, need: styles.need };

type Editor = NonNullable<ReturnType<typeof useLocalEditor>>;

function commentRanges(editor: Editor): { from: number; to: number }[] {
  const set = commentHighlightKey.getState(editor.state);
  return set ? set.find().map((d) => ({ from: d.from, to: d.to })) : [];
}

/** Quiet time after the last text change before the marks are found again (as the hints, PERF-11). */
export const MARKS_RECOMPUTE_MS = 300;
const REFRESH = "ductusMarksRefresh";
type MarksState = { set: DecorationSet; stale: boolean };

function drawMarks(doc: PmNode): MarksState {
  const decos = allPlaces(doc, []).flatMap((p) => (CLASS[p.kind] ? [Decoration.inline(p.from, p.to, { class: CLASS[p.kind]!, "data-mark": p.kind })] : []));
  return { set: DecorationSet.create(doc, decos), stale: false };
}

function marksPlugin() {
  // The marks follow the text alone: a move of the cursor draws the same set (PERF-9). A typed key only maps them
  // through the change; the whole text is read again once typing pauses (PERF-11).
  return new Plugin<MarksState>({
    key: KEY,
    state: {
      init: (_, state) => drawMarks(state.doc),
      apply: (tr, value, _old, state) => {
        if (tr.getMeta(REFRESH)) return drawMarks(state.doc);
        if (!tr.docChanged) return value;
        return { set: value.set.map(tr.mapping, tr.doc), stale: true };
      },
    },
    view: () => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      return {
        update(view, prev) {
          if (view.state.doc === prev.doc || !KEY.getState(view.state)?.stale) return;
          clearTimeout(timer);
          timer = setTimeout(() => {
            timer = undefined;
            if (view.isDestroyed || !KEY.getState(view.state)?.stale) return;
            view.dispatch(view.state.tr.setMeta(REFRESH, true).setMeta("addToHistory", false));
          }, MARKS_RECOMPUTE_MS);
        },
        destroy() { clearTimeout(timer); timer = undefined; },
      };
    },
    props: {
      decorations(state) { return KEY.getState(state)?.set ?? null; },
    },
  });
}

/**
 * ED-45 (P2-17): the popover of one mark, as in the prototype: the explanation, "Sljedeće mjesto ›",
 * for a citation typed as text "Poveži u Literaturi" (opens the Literatura group of the right panel),
 * when there is another mark of the kind, and for "Za provjeru" "Provjereno, ukloni" (only when the
 * text can be written; a submitted work only explains).
 */
/** ED-CIJELI (r.525, prototype text2.js holePop t2HSave): "Što treba provjeriti" and "Gdje", kept beside the mark. */
function HoleNoteFields({ initial, keepable, onSave }: { initial: HoleNote; keepable: boolean; onSave: (note: HoleNote) => boolean }) {
  const id = useId();
  const [note, setNote] = useState(initial.note);
  const [link, setLink] = useState(initial.link);
  const [state, setState] = useState<"idle" | "saved" | "failed">("idle");
  if (!keepable) return <p>{t.actions.holeNoteUnavailable}</p>;
  return (
    <div className={styles.note}>
      <label htmlFor={`${id}-what`}>{t.actions.noteWhat}</label>
      <textarea id={`${id}-what`} rows={4} value={note} placeholder={t.actions.noteWhatHint} maxLength={500}
        onChange={(e) => { setNote(e.currentTarget.value); setState("idle"); }} />
      <label htmlFor={`${id}-where`}>{t.actions.noteWhere}</label>
      <input id={`${id}-where`} value={link} placeholder={t.actions.noteWhereHint} maxLength={500}
        onChange={(e) => { setLink(e.currentTarget.value); setState("idle"); }} />
      {isOpenableLink(link.trim()) && <p><a href={link.trim()} target="_blank" rel="noopener noreferrer">{t.actions.noteOpen}</a></p>}
      <div className={styles.actions}>
        <Button tone="quiet" onClick={() => setState(onSave({ note, link }) ? "saved" : "failed")}>{t.actions.noteSave}</Button>
      </div>
      <p role="status">{state === "saved" ? t.actions.noteSaved : state === "failed" ? t.actions.holeNoteUnavailable : ""}</p>
    </div>
  );
}

/**
 * ED-CIJELI (prototype sources2.js "Citirano prema", s2Via): the secondary source of a linked citation, below the
 * popover's buttons as in the prototype: the label, the field and "Spremi" in one row, then how it will read in the text.
 */
function CiteViaField({ initial, inner, onSave }: { initial: string; inner: string; onSave: (via: string) => boolean }) {
  const id = useId();
  const [via, setVia] = useState(initial);
  const [failed, setFailed] = useState(false);
  return (
    <div className={styles.note}>
      <label htmlFor={`${id}-via`}>{t.actions.via}</label>
      <div className={styles.viaRow}>
        <input id={`${id}-via`} value={via} placeholder={t.actions.viaHint} maxLength={200}
          aria-invalid={failed || undefined} aria-describedby={`${id}-via-note`}
          onChange={(e) => { setVia(e.currentTarget.value); setFailed(false); }} />
        <Button tone="secondary" size="small" onClick={() => setFailed(!onSave(via))}>{t.actions.viaSave}</Button>
      </div>
      <p id={`${id}-via-note`} className={styles.caption}>{failed ? t.actions.viaInvalid : t.actions.viaNote(inner)}</p>
    </div>
  );
}

/** Prototype app.js 716/741: "Stranica" with "Spremi"; Enter in the field saves too. */
function CitePageField({ initial, focus, onSave }: { initial: string; focus?: boolean; onSave: (page: string) => boolean }) {
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  // The window is hidden until it is placed, and a hidden field takes no focus.
  useEffect(() => {
    if (!focus) return;
    const frame = requestAnimationFrame(() => { field.current?.focus({ preventScroll: true }); field.current?.select(); });
    return () => cancelAnimationFrame(frame);
  }, [focus]);
  const [page, setPage] = useState(initial);
  const [failed, setFailed] = useState(false);
  const save = () => setFailed(!onSave(page));
  return (
    <div className={styles.note}>
      <label htmlFor={`${id}-page`}>{t.actions.page}</label>
      <div className={styles.viaRow}>
        <input ref={field} id={`${id}-page`} value={page} placeholder={t.actions.pageHint} aria-invalid={failed || undefined}
          onChange={(e) => { setPage(e.currentTarget.value); setFailed(false); }}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); save(); } }} />
        <Button size="small" onClick={save}>{t.actions.pageSave}</Button>
      </div>
      {failed && <p role="alert" className={styles.caption}>{t.actions.pageInvalid}</p>}
    </div>
  );
}

export function MarkActions({ place, more, nextLabel = t.actions.next, editable, onNext, onRemove, onLink, sources, onSource, onAskSource, entry, onShowSource, onGoOn, plainOffer, chapter, recent, onNewSource, holeNote, via, cite }: {
  place: Place; more: boolean; editable: boolean;
  /** IDE-R3: among citations without a source the button says that it goes to the next of them. */
  nextLabel?: string; onNext: () => void; onRemove: () => void; onLink: () => void;
  /** ED-104: set when the hole asks for a source; the work's sources to choose from. */
  sources?: readonly { id: string; label: string }[];
  onSource?: (id: string) => void;
  onAskSource?: () => void;
  /** ED-132: for a linked citation, its source's entry in the bibliography. */
  entry?: string;
  onShowSource?: () => void;
  onGoOn?: () => void;
  /** ED-CIJELI (prototype text2.js plainPop): for a citation typed as text, the sources that fit it. */
  plainOffer?: PlainSources;
  /** ED-CIJELI (r.525): the sources of the group "Zadnje korišteni" of a hole that asks for a source; `sources` then lists the rest. */
  recent?: readonly { id: string; label: string }[];
  /** IDE-R2: the sources already cited in the chapter of the hole, before `recent`. */
  chapter?: readonly { id: string; label: string }[];
  /** ED-CIJELI (r.524): "Dodaj novi izvor…" opens the new source dialog (with the typed author and year); without it the Literatura group opens. */
  onNewSource?: () => void;
  /** ED-CIJELI (r.525): the note fields of a "Za provjeru" mark. */
  holeNote?: { initial: HoleNote; keepable: boolean; onSave: (note: HoleNote) => boolean };
  /** ED-CIJELI (prototype sources2.js): "Citirano prema" of a linked citation; `onSave` is absent where the text cannot be written. */
  via?: { initial: string; inner: string; onSave?: (via: string) => boolean };
  /** Prototype app.js 716: the source's author and year, its title, and the page field with "Ukloni navod" (only where the text can be written). */
  cite?: { label: string; title: string; page: string; editPage?: boolean; onSavePage?: (page: string) => boolean; onRemove?: () => void;
    /** ED-POB-96: the other sources of the work, to point the citation to one of them. */
    others?: readonly { id: string; label: string }[]; onSource?: (id: string) => void;
    /** IDE-R4: the citations that stand one after another here; an action is absent where it would change nothing. */
    run?: { size: number; onJoin?: () => void; onByName?: () => void; onByYear?: () => void } };
}) {
  const hole = place.kind === "hole";
  const plain = place.kind === "plain";
  if (place.kind === "cite" && entry !== undefined && onShowSource) {
    return (
      <>
        {cite ? <><p><b>{cite.label}</b></p>{cite.title !== "" && <p className={styles.muted}>{cite.title}</p>}</> : <p className={styles.entry}>{entry}</p>}
        {editable && cite?.onSavePage && <CitePageField key={`${place.from}:${cite.page}:${cite.editPage}`} focus={cite.editPage} initial={cite.page} onSave={cite.onSavePage} />}
        <div className={styles.actions}>
          <button type="button" className={styles.lnk} onClick={onShowSource}>{t.actions.showSource}</button>
          {editable && cite?.onRemove && <button type="button" className={styles.lnk} onClick={cite.onRemove}>{t.actions.removeCite}</button>}
        </div>
        {editable && cite?.run && <div className={styles.actions} role="group" aria-label={t.actions.run(cite.run.size)}>
          <span className={styles.caption}>{t.actions.run(cite.run.size)}</span>
          {cite.run.onJoin && <button type="button" className={styles.lnk} onClick={cite.run.onJoin}>{t.actions.runJoin}</button>}
          {cite.run.onByName && <button type="button" className={styles.lnk} onClick={cite.run.onByName}>{t.actions.runByName}</button>}
          {cite.run.onByYear && <button type="button" className={styles.lnk} onClick={cite.run.onByYear}>{t.actions.runByYear}</button>}
        </div>}
        {editable && cite?.onSource && cite.others && cite.others.length > 0 && <details key={place.from}><summary>{t.actions.changeSource}</summary>
          <div className={styles.others}>
            {cite.page !== "" && <p className={styles.caption}>{t.actions.changeSourcePage}</p>}
            <SearchableList items={cite.others} onSelect={(s) => cite.onSource!(s.id)} />
          </div></details>}
        {/* Prototype text2.js 71: the secondary-source section sits in a collapsible group, closed unless it already holds a value. */}
        {via && (editable && via.onSave
          ? <details open={via.initial !== "" || undefined}><summary>{t.actions.viaMore}</summary><CiteViaField key={`${place.from}:${via.initial}`} initial={via.initial} inner={via.inner} onSave={via.onSave} /></details>
          : via.initial !== "" && <details open><summary>{t.actions.viaMore}</summary><p className={styles.caption}>{t.actions.viaRead(via.initial)}</p></details>)}
      </>
    );
  }
  if (hole && sources && editable && onSource) {
    return (
      <>
        <p><b>{t.actions.sourceTitle}</b></p>
        <p>{t.actions.sourceIntro}</p>
        {chapter && chapter.length > 0 && <><p>{t.actions.chapterSources}</p><ul>{chapter.map((s) => (
          <li key={s.id}><Button tone="quiet" onClick={() => onSource(s.id)}>{s.label}</Button></li>))}</ul></>}
        {recent && recent.length > 0 && <><p>{t.actions.recentSources}</p><ul>{recent.map((s) => (
          <li key={s.id}><Button tone="quiet" onClick={() => onSource(s.id)}>{s.label}</Button></li>))}</ul></>}
        {sources.length > 0 && ((recent?.length ?? 0) + (chapter?.length ?? 0) > 0
          ? <details><summary>{t.actions.allSources(sources.length)}</summary><ul>{sources.map((s) => (
            <li key={s.id}><Button tone="quiet" onClick={() => onSource(s.id)}>{s.label}</Button></li>))}</ul></details>
          : <><p>{t.actions.allSources(sources.length)}</p><ul>{sources.map((s) => (
            <li key={s.id}><Button tone="quiet" onClick={() => onSource(s.id)}>{s.label}</Button></li>))}</ul></>)}
        <div className={styles.actions}>
          <Button tone="quiet" onClick={onNewSource ?? onLink}>{t.actions.newSource}</Button>
          {more && <Button tone="quiet" onClick={onNext}>{nextLabel}</Button>}
        </div>
      </>
    );
  }
  if (plain && plainOffer && editable && onSource) {
    const pick = (s: { id: string; label: string }) => <li key={s.id}><Button tone="quiet" onClick={() => onSource(s.id)}>{s.label}</Button></li>;
    return (
      <>
        <p><b>{t.actions.plainTitle}</b></p>
        <p>{t.actions.plainIntro(plainOffer.text)}</p>
        {plainOffer.match.length > 0 ? <><p>{t.actions.plainMatch}</p><ul>{plainOffer.match.map(pick)}</ul></> : <p>{t.actions.plainNoMatch}</p>}
        {plainOffer.rest.length > 0 && <details><summary>{t.actions.plainOthers(plainOffer.rest.length)}</summary><ul>{plainOffer.rest.map(pick)}</ul></details>}
        <div className={styles.actions}>
          <Button tone="quiet" onClick={onNewSource ?? onLink}>{t.actions.newSource}</Button>
          {plainOffer.author !== "" && <span className={styles.caption}>{plainOffer.author}{plainOffer.year ? `, ${plainOffer.year}` : ""}</span>}
          {more && <Button tone="quiet" onClick={onNext}>{nextLabel}</Button>}
        </div>
      </>
    );
  }
  return (
    <>
      <p><b>{hole ? t.actions.holeTitle : place.name}</b></p>
      <p>{t.explain[place.kind]}</p>
      {hole && editable && holeNote && <HoleNoteFields key={`${place.from}:${place.to}`} initial={holeNote.initial} keepable={holeNote.keepable} onSave={holeNote.onSave} />}
      {(more || ((hole || plain) && editable)) && (
        <div className={styles.actions}>
          {hole && editable && <Button onClick={onRemove}>{t.actions.checked}</Button>}
          {hole && editable && onAskSource && <Button tone="quiet" onClick={onAskSource}>{t.actions.askSource}</Button>}
          {plain && editable && <Button onClick={onLink}>{t.actions.link}</Button>}
          {more && <Button tone="quiet" onClick={onNext}>{nextLabel}</Button>}
        </div>
      )}
    </>
  );
}

/** The device store for the notes beside marks and the recent sources; null where the browser gives none. */
function deviceStore(): Storage | null {
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
}

// Link positions and the original label belong to the immutable document at the click.
type LinkTarget = { refused?: boolean; doc: PmNode; rect: ClickRect; href: string; from: number; to: number };

const NO_PLACES: Place[] = [];
const placesOf = (editor: NonNullable<ReturnType<typeof useLocalEditor>>): Place[] =>
  allPlaces(editor.state.doc, commentRanges(editor), adviceRanges(editor.state));

export function MarksHost({ workId = "" }: { workId?: string } = {}) {
  const editor = useLocalEditor();
  // The popover's anchor for Escape's focus return and its outside-click rule: the text itself.
  const anchor = useMemo(() => ({ current: editor && !editor.isDestroyed ? editor.view.dom : null }), [editor]);
  const [legend, setLegend] = useState(false);
  const [pick, setPick] = useState<{ rect: ClickRect; at: Place[]; cite?: CitePick & { doc: PmNode }; citeError?: string; editPage?: boolean } | null>(null);
  // Prototype acad.js 46: a click on a link says where it goes, with "Otvori", "Uredi" and "Ukloni poveznicu".
  const [linkPick, setLinkPick] = useState<LinkTarget | null>(null);
  const [linkEdit, setLinkEdit] = useState<LinkTarget | null>(null);
  // A draft belongs to this editor and work, even if a new work reuses the same editor.
  useLayoutEffect(() => { setLinkPick(null); setLinkEdit(null); }, [editor, workId]);
  useEscLayer(pick !== null, () => setPick(null), { popover: true, returnTo: () => anchor.current });
  useEscLayer(linkPick !== null, () => setLinkPick(null), { popover: true, returnTo: () => anchor.current });
  const [width, setWidth] = useState(() => (typeof window === "undefined" ? 0 : window.innerWidth));
  // ED-126: "Procjena stranica u rubu" from the view menu.
  const [pagesOn, setPagesOn] = useState(false);
  useEffect(() => { setPagesOn(readPageEstimate()); return watchPageEstimate(setPagesOn); }, []);
  // "Rub lista s oznakama": the gutter shows only when it is wide enough and the choice is on.
  const [gutterOn, setGutterOn] = useState(true);
  useEffect(() => { setGutterOn(readGutter()); return watchGutter(setGutterOn); }, []);
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const bump = ({ transaction }: { transaction: Transaction }) => {
      // Gutter dots depend on the final positions after pagination. Do not mix
      // the continuous view's word-count estimate with measured page numbers.
      if (transaction.getMeta(PAGED_KEY) || (pagesOn && transaction.docChanged && !PAGED_KEY.getState(editor.state)?.pages)) {
        setTick((n) => n + 1);
      }
    };
    editor.on("transaction", bump);
    return () => { editor.off("transaction", bump); };
  }, [editor, pagesOn]);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.registerPlugin(marksPlugin());
    // ED-45: the ghost text of an empty paragraph; none while the text cannot be written.
    editor.registerPlugin(ghostPlugin(() => editor.isEditable, styles.ghost ?? ""));
    editor.registerPlugin(variantDiffPlugin({ added: styles.variantAdded ?? "", missing: styles.variantMissing ?? "" }));
    return () => { if (!editor.isDestroyed) { editor.unregisterPlugin(KEY); editor.unregisterPlugin(GHOST_KEY); editor.unregisterPlugin(VARIANT_DIFF_KEY); } };
  }, [editor]);
  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // A note beside a hole is kept under the hole's context (the words before it); an edit that changes those words
  // follows each hole through the change and moves its note, so revising the sentence does not lose the note.
  useEffect(() => {
    if (!editor || editor.isDestroyed || !workId) return;
    const follow = ({ transaction: tr }: { transaction: Transaction }) => {
      if (!tr.docChanged || !hasHoleNotes(deviceStore(), workId)) return;
      moveHoleNotes(deviceStore(), workId, holeMoves(tr.before, tr.doc, tr.mapping));
    };
    editor.on("transaction", follow);
    return () => { editor.off("transaction", follow); };
  }, [editor, workId]);

  // Recomputed on a change of the comment highlight, and of the text once typing pauses; a cursor move changes neither.
  const places = useEditorRead(editor, placesOf, NO_PLACES);
  // ED-38 (prune.js ctxAlerts): citations with a confirmation the mentor asked for are a line in the
  // "Uz tekst" alert row; it opens the sources group, where the request is answered.
  const needs = places.filter((p) => p.kind === "need").length;
  useEffect(() => { reportAlert(NEED_ALERT, needs > 0 ? { group: "sources", text: t.needAlert(needs) } : null); }, [needs]);
  useEffect(() => () => reportAlert(NEED_ALERT, null), []);

  // One click, one popover: a single mark opens its own explanation, several open "Na ovom mjestu".
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const dom = editor.view.dom;
    const onClick = (event: MouseEvent) => {
      const hit = editor.view.posAtCoords({ left: event.clientX, "top": event.clientY });
      const anchorEl = event.target instanceof Element ? event.target.closest("a[href]") : null;
      // An outside press can fail to save the draft. Never rebind its inputs to a second link.
      if (linkEdit && anchorEl) { event.preventDefault(); return; }
      if (hit && anchorEl && dom.contains(anchorEl) && editor.schema.marks.link) {
        const { doc } = editor.state;
        const href = anchorEl.getAttribute("href") ?? "";
        const range = getMarkRange(doc.resolve(hit.pos), editor.schema.marks.link, { href })
          ?? getMarkRange(doc.resolve(Math.max(0, hit.pos - 1)), editor.schema.marks.link, { href });
        if (range) {
          event.preventDefault();
          setPick(null);
          setLinkPick({ doc, rect: clickRect(event), href, from: range.from, to: range.to });
          return;
        }
      }
      setLinkPick(null);
      const at = hit ? marksForClick(placesAt(places, hit.pos)) : [];
      // ED-98: on a phone a comment alone opens its card, not a popover (prototype text2.js).
      // ED-119: wider, it opens Komentari with that comment in focus (prototype app.js `.cmt`).
      if (hit && at.length > 0 && at.every((p) => p.kind === "cmt")) {
        setPick(null);
        openComment(hit.pos);
        return;
      }
      // ED-132: a citation linked to a source, with no other mark there, says how it will stand in Literatura.
      const cite = hit && at.length === 0 ? linkedCiteAt(editor.state.doc, hit) : null;
      const rect = clickRect(event);
      // ED-POB-02: a double click on a citation goes straight to its page.
      if (cite) { setPick({ rect, at: [cite.place], cite: { ...cite, doc: editor.state.doc }, editPage: event.detail >= 2 }); return; }
      setPick(at.length ? { rect, at } : null);
    };
    dom.addEventListener("click", onClick);
    return () => dom.removeEventListener("click", onClick);
  }, [editor, places, linkEdit]);
  // ED-POB-96: a window that grows (a section opened) is placed again, so its end does not go under the screen's edge.
  const pickBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = pickBox.current;
    if (!pick || !box || typeof ResizeObserver === "undefined") return undefined;
    let height = box.offsetHeight;
    const grown = new ResizeObserver(() => { if (box.offsetHeight > height) setTick((n) => n + 1); height = box.offsetHeight; });
    grown.observe(box);
    return () => grown.disconnect();
  }, [pick]);
  // ED-60: "Što znače oznake" opens from the view menu (dialog-request), as in the prototype.
  useDialogRequest("marks", () => setLegend(true), !!editor && !editor.isDestroyed);
  // IDE-R3: the bar's "Navodi bez izvora" walks all of them in the order of the text, each with its own window.
  const openUnsourced = (from: number) => {
    if (!editor || editor.isDestroyed) return;
    // Read from the text now: the list kept for drawing waits until typing pauses.
    const doc = editor.state.doc;
    const next = placeFrom(allPlaces(doc, []).filter((p) => isUnsourced(doc, p)), from);
    if (!next) return;
    setLinkPick(null);
    closeDrawer(); // On a narrow screen the panel that asked covers the text.
    editor.chain().setTextSelection({ from: next.from, to: next.to }).setMeta(QUIET_SELECTION, true).scrollIntoView().focus().run();
    setPick({ rect: editor.view.coordsAtPos(next.from), at: [next] });
  };
  useDialogRequest("unsourced", () => openUnsourced(editor!.state.selection.to), !!editor && !editor.isDestroyed);
  // ED-POB-96: the same small window from the button at the cursor (toolbar), so without a mouse too.
  useDialogRequest("cite", () => {
    const pos = editor ? citationAtCursor(editor.state) : null;
    const cite = editor && pos !== null ? linkedCiteAt(editor.state.doc, { pos, inside: pos }) : null;
    if (!editor || !cite) return;
    setLinkPick(null);
    setPick({ rect: editor.view.coordsAtPos(cite.place.from), at: [cite.place], cite: { ...cite, doc: editor.state.doc } });
  }, !!editor && !editor.isDestroyed);
  const host = editor && !editor.isDestroyed ? editor.view.dom.parentElement : null;
  // The gutter is drawn into a layer of its own inside the text's box, not into the box itself: Tiptap's EditorContent
  // moves every child of that box into a new element when it unmounts, and React then could not remove a gutter
  // portalled straight into it ("Kako vidi nastavnik" broke the page). The layer moves along and keeps the gutter.
  const [layer] = useState(() => {
    if (typeof document === "undefined") return null;
    const div = document.createElement("div");
    div.style.display = "contents";
    return div;
  });
  useLayoutEffect(() => {
    if (!host || !layer) return;
    host.append(layer);
    return () => { layer.remove(); };
  }, [host, layer]);

  if (!editor || editor.isDestroyed) return null;
  const go = (p: Place) => {
    setPick(null);
    // ED-98: on a phone a comment chosen in the list „Na ovom mjestu” opens its card.
    if (p.kind === "cmt" && cardFits(window.innerWidth)) { requestCommentCard(p.from); return; }
    // ED-119: wider, the comment is also brought into focus in Komentari.
    if (p.kind === "cmt") { requestPanel("comments"); requestCommentFocus(p.from); }
    editor.chain().setTextSelection({ from: p.from, to: p.to }).scrollIntoView().focus().run();
  };
  const jump = (kind: MarkKind) => {
    const target = nextPlace(places, kind, editor.state.selection.to);
    if (target) go(target);
  };
  // ED-45: "Provjereno, ukloni" takes the [?] out; only while the text can be written.
  const remove = (p: Place) => {
    setPick(null);
    if (!editor.isEditable || p.kind !== "hole") return;
    if (workId) clearHoleNote(deviceStore(), workId, holeContext(editor.state.doc, p));
    editor.chain().focus().deleteRange(holeRemoval(editor.state.doc, p)).run();
  };
  // ED-CIJELI (r.524): the typed citation is selected, so the source made in the dialog ("Dodaj i navedi") stands in its place.
  const newSource = (p: Place, prefill?: { author: string; year?: number }) => {
    setPick(null);
    if (editor.isEditable && (p.kind === "hole" || p.kind === "plain")) editor.commands.setTextSelection({ from: p.from, to: p.to });
    if (!requestNewSource(document, undefined, prefill?.author ? prefill : undefined)) requestPanel("sources");
  };
  const base = host?.getBoundingClientRect();
  // Not "top": the no-direct-api guard reads a bare `top` as the window alias.
  const topOf = (pos: number) => {
    // Screen px to the gutter's CSS px (ED-TECNA-LJESTVICA).
    try { return (editor.view.coordsAtPos(pos).top - base!.top) / cssZoomOf(host!); } catch { return null; }
  };
  const dots = !host || !base || !gutterOn || !showGutter(width) ? [] : gutterDots(places, topOf, (p) => isUnsourced(editor.state.doc, p));
  const pageMarks = !pagesOn || PAGED_KEY.getState(editor.state)?.pages || !host || !base || !gutterOn || !showGutter(width) ? []
    : pageStarts(editor.state.doc).map((p) => ({ ...p, y: topOf(p.pos) })).filter((p) => p.y !== null);

  const canChangeLink = (target: LinkTarget) => !editor.isDestroyed && editor.isEditable && editor.state.doc === target.doc;
  const linkFields = linkEdit && {
    initial: linkEdit.href, initialText: linkEdit.doc.textBetween(linkEdit.from, linkEdit.to, " "), onClose: () => setLinkEdit(null),
    onSave: (href: string, text: string): boolean | "stale" | "refused" => {
      if (!canChangeLink(linkEdit)) return "stale";
      // The phone sheet also has a confirm button when nothing was changed.
      if (href.trim() === linkEdit.href && text === linkEdit.doc.textBetween(linkEdit.from, linkEdit.to, " ")) {
        setLinkEdit(null);
        return true;
      }
      const outcome = applyLink(editor, href, linkEdit, text);
      if (outcome === "invalid") return false;
      // Tiptap may return success when a transaction filter kept the old document.
      if (outcome !== "done" || editor.state.doc === linkEdit.doc) return "refused";
      setLinkEdit(null);
      return true;
    },
  };

  const groups = pick && holeNeedsSource(editor.state.doc, pick.at[0]!)
    ? holeSourceGroups(editor.state.doc, pick.at[0]!, workId ? readRecent(deviceStore(), workId) : []) : undefined;
  // A coordinate can now point at another citation. Check before reading it, including
  // inside callbacks, as the document can change without a React render.
  const currentCite = () => !editor.isDestroyed && editor.isEditable && pick?.cite?.doc === editor.state.doc;
  const applyCite = (make: () => Transaction | null) => {
    if (!pick?.cite) return "blocked";
    if (!currentCite()) {
      setPick({ ...pick, citeError: t.actions.citeStale });
      return "blocked";
    }
    const tr = make();
    if (!tr) {
      if (pick.citeError) setPick({ ...pick, citeError: undefined });
      return "invalid";
    }
    editor.view.dispatch(tr);
    if (editor.state.doc === tr.before) {
      setPick({ ...pick, citeError: t.actions.citeRefused });
      return "blocked";
    }
    return "applied";
  };
  const saveField = (make: () => Transaction | null) => {
    const result = applyCite(make);
    if (result === "applied") setPick(null);
    return result !== "invalid"; // Only malformed input should flag the field.
  };
  // IDE-R4: joining and ordering keep the text focused, so Ctrl+Z takes them back at once.
  const run = pick?.cite && currentCite() ? citationRun(editor.state, pick.cite.place.from) : null;
  const change = (make: () => Transaction | null) => () => {
    if (applyCite(make) !== "applied") return;
    setPick(null);
    editor.view.focus();
  };

  // ED-60 (Ductus#2058 c.7187555639): no counter bar under the editor, as in the prototype, whose
  // counts are in the review; the jump to the next mark of a kind is the popover's "Sljedeće mjesto ›".
  const lone = pick && pick.at.length === 1 && isUnsourced(editor.state.doc, pick.at[0]!) ? pick.at[0]! : null;
  const moreUnsourced = !!lone && places.filter((p) => isUnsourced(editor.state.doc, p)).length > 1;

  return (
    <>
      <MarkPreview editor={editor} />
      {host && layer && dots.length + pageMarks.length > 0 ? createPortal(
        <div className={styles.gutter} aria-hidden="true" data-gutter="" aria-label={t.gutter}>
          {pageMarks.map((p) => (
            <span key={`page:${p.page}`} className={styles.page} data-page-estimate={p.page} title={t.pages.title}
              style={{ top: p.y! }}>{t.pages.mark(p.page)}</span>
          ))}
          {dots.map((d) => (
            <button key={`${d.place.kind}:${d.place.from}`} type="button" tabIndex={-1}
              className={`${styles.dot} ${d.kind === "cmt" ? styles.dotCmt : d.kind === "source" ? styles.dotSource : styles.dotHole}`} title={d.place.name}
              style={{ top: d.y, left: -22 - d.offset }} onClick={() => go(d.place)} />
          ))}
        </div>, layer) : null}
      {pick ? (
        <Popover open anchor={anchor} getAnchorRect={() => pick.rect} label={pick.at.length > 1 ? t.here : pick.at[0]!.name} onClose={() => setPick(null)}>
          <div className={styles.pick} ref={pickBox}>
          {pick.at.length > 1 ? (
            <>
              <h3>{t.here}</h3>
              <ul>{pick.at.map((p) => (
                <li key={`${p.kind}:${p.from}`}>
                  <Button tone="quiet" onClick={() => go(p)}>{p.name} <span className={styles.level}>, {t.levelNames[p.level]}, {t.open}</span></Button>
                </li>))}
              </ul>
            </>
          ) : <MarkActions place={pick.at[0]!} more={lone ? moreUnsourced : hasNext(places, pick.at[0]!.kind)}
                nextLabel={lone ? t.actions.nextSource : undefined}
                editable={editor.isEditable} onNext={() => (lone ? openUnsourced(lone.from + 1) : jump(pick.at[0]!.kind))} onRemove={() => remove(pick.at[0]!)}
                onLink={() => { setPick(null); requestPanel("sources"); }}
                onNewSource={() => { const p = pick.at[0]!; const offer = p.kind === "plain" ? plainSources(editor.state.doc, p) : undefined; newSource(p, offer ? { author: offer.author, ...(offer.year ? { year: offer.year } : {}) } : undefined); }}
                plainOffer={pick.at[0]!.kind === "plain" && editor.isEditable ? plainSources(editor.state.doc, pick.at[0]!) : undefined}
                sources={groups?.rest}
                chapter={groups?.chapter}
                recent={groups?.recent}
                holeNote={pick.at[0]!.kind === "hole" && workId ? {
                  initial: readHoleNote(deviceStore(), workId, holeContext(editor.state.doc, pick.at[0]!)), keepable: canKeepHoleNote(deviceStore()),
                  onSave: (n) => saveHoleNote(deviceStore(), workId, holeContext(editor.state.doc, pick.at[0]!), n) } : undefined}
                onSource={(id) => { const p = pick.at[0]!; setPick(null); linkHoleToSource(editor, p, id); }}
                onAskSource={() => { const p = pick.at[0]!; setPick(null); askSourceInstead(editor, p); }}
                entry={pick.cite?.entry}
                cite={pick.cite ? {
                  label: pick.cite.label, title: pick.cite.title, page: pick.cite.locator, editPage: pick.editPage,
                  ...(editor.isEditable ? {
                    onSavePage: (page: string) => saveField(() => setCitationPage(editor.state, pick.cite!.place.from, page)),
                    ...(run && (run.apart || outOfOrder(run, "name") || outOfOrder(run, "year")) ? { run: {
                      size: run.members.length,
                      ...(run.apart ? { onJoin: change(() => joinRun(editor.state, run)) } : {}),
                      ...(outOfOrder(run, "name") ? { onByName: change(() => orderRun(editor.state, run, "name")) } : {}),
                      ...(outOfOrder(run, "year") ? { onByYear: change(() => orderRun(editor.state, run, "year")) } : {}),
                    } } : {}),
                    others: listedSources(editor.state.doc.toJSON()).filter((s) => s.id !== pick.cite!.sourceId).map((s) => ({ id: s.id, label: s.entry })),
                    onSource: (id: string) => {
                      const { from } = pick.cite!.place;
                      if (applyCite(() => setCitationSource(editor.state, from, id)) !== "applied") return;
                      const doc = editor.state.doc;
                      const cite = linkedCiteAt(doc, { pos: from, inside: from });
                      if (cite?.sourceId !== id) return;
                      rememberCited(id);
                      // Keep the draft open on the accepted source.
                      setPick({ rect: pick.rect, at: [cite.place], cite: { ...cite, doc }, editPage: pick.editPage });
                    },
                    onRemove: change(() => removeCitation(editor.state, pick.cite!.place.from)),
                  } : {}),
                } : undefined}
                via={pick.cite?.canVia ? {
                  initial: pick.cite.via,
                  inner: citeInner(((currentCite() ? editor.view.nodeDOM(pick.cite.place.from) : null) as Element | null)?.getAttribute?.("data-cite-label") ?? "", pick.cite.via),
                  onSave: (v) => saveField(() => setCitationVia(editor.state, pick.cite!.place.from, v)),
                } : undefined}
                onShowSource={pick.cite ? () => { const c = pick.cite!; setPick(null); showInLiterature(c.entry); } : undefined} />}
          {pick.citeError && <p role="alert" className={styles.caption}>{pick.citeError}</p>}
          </div>
        </Popover>
      ) : null}
      {linkPick ? (
        <Popover open anchor={anchor} getAnchorRect={() => linkPick.rect} label={linkHr.title} onClose={() => setLinkPick(null)}>
          <div className={styles.pick}>
            <p><b>{linkHr.title}</b></p>
            <p className={styles.quote}>{linkPick.href}</p>
            {linkPick.refused && <p role="alert">{linkHr.refused}</p>}
            <div className={styles.actions}>
              {<a className={styles.lnk} href={linkPick.href} target="_blank" rel="noopener noreferrer" onClick={() => setLinkPick(null)}>{linkHr.open}</a>}
              {editor.isEditable && <button type="button" className={styles.lnk} onClick={() => {
                setLinkPick(null);
                if (canChangeLink(linkPick)) setLinkEdit(linkPick);
              }}>{linkHr.edit}</button>}
              {editor.isEditable && <button type="button" className={styles.lnk} onClick={() => {
                if (canChangeLink(linkPick) && (!removeLinkAt(editor, linkPick) || editor.state.doc === linkPick.doc)) {
                  setLinkPick({ ...linkPick, refused: true });
                  return;
                }
                setLinkPick(null);
              }}>{linkHr.remove}</button>}
            </div>
          </div>
        </Popover>
      ) : null}
      {linkEdit && linkFields ? (fitsBesideText() ? <LinkPop anchor={anchor} rect={linkEdit.rect} {...linkFields} /> : <LinkDialog {...linkFields} />) : null}
      <Dialog sheet open={legend} title={t.legend.title} onClose={() => setLegend(false)}>
        <p>{t.legend.intro}</p>
        {legend && marksKey.getState(editor.state) && <WritingMarksLegend />}
        {t.legend.groups.map((g) => (
          <section key={g.name}>
            <h3>{g.name}</h3>
            {g.rows.map((r) => (
              <div key={r.kind} className={styles.legendRow}>
                <span>{r.sample}</span>
                <span><strong>{r.kind}</strong>. {r.text} <span className={styles.level}>{t.legend.who}: {r.who}</span></span>
              </div>
            ))}
          </section>
        ))}
      </Dialog>
    </>
  );
}
