"use client";

// WEB-2129 (par-e-oznake): marks in the text, the gutter, "Na ovom mjestu", the
// legend (from the view menu) and the jump from a mark's popover. Rendered inside the LocalDocumentProvider
// (sessionControls of the work page), so it reads the live editor and only draws:
// decorations and an overlay, never a change of the document.
import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { Button, Dialog } from "@ductura/ui";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { Plugin, PluginKey, type Transaction } from "@tiptap/pm/state";

import { commentHighlightKey } from "../../../../../editor-core/src/editor/comment-anchor.ts";
import { useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { requestPanel } from "../../../../../../src/components/editor/layout-prefs/open-panel.ts";
import { useDialogRequest } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { adviceRanges } from "../hints/HintsHost";
import { allPlaces, gutterDots, hasNext, holeRemoval, nextPlace, placesAt, showGutter, type MarkKind, type Place } from "./marks-model";
import { marksHr as t } from "./messages.hr";
import styles from "./Marks.module.css";
import { reportAlert } from "../../../../../../src/components/editor/layout-prefs/context-alerts.ts";
import { GHOST_KEY, ghostPlugin } from "./ghost";
import { pageStarts, readPageEstimate, watchPageEstimate } from "./page-estimate";
import { cardFits, requestCommentCard, requestCommentFocus } from "../comments/comment-card";
import { askSourceInstead, holeNeedsSource, holeSourceGroups, linkHoleToSource, sourcesOf } from "./hole-source";
import { canKeepHoleNote, clearHoleNote, hasHoleNotes, holeContext, holeMoves, isOpenableLink, moveHoleNotes, readHoleNote, saveHoleNote, type HoleNote } from "./hole-note";
import { readRecent } from "../sources-mention/recent-sources";
import { requestNewSource } from "../sources-mention/new-source-request";
import { citeInner, linkedCiteAt, setCitationVia, showInLiterature, type CitePick } from "./cite-source";
import { plainSources, type PlainSources } from "./plain-source";

const NEED_ALERT = "marks-need-proof";

/**
 * A click on a comment alone in the text: up to 1050 px its card (ED-98), wider the Komentari group of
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

const KEY = new PluginKey("ductusMarks");
const CLASS: Partial<Record<MarkKind, string>> = { hole: styles.hole, plain: styles.plain, need: styles.need };

type Editor = NonNullable<ReturnType<typeof useLocalEditor>>;

function commentRanges(editor: Editor): { from: number; to: number }[] {
  const set = commentHighlightKey.getState(editor.state);
  return set ? set.find().map((d) => ({ from: d.from, to: d.to })) : [];
}

function marksPlugin() {
  return new Plugin({
    key: KEY,
    props: {
      decorations(state) {
        const decos = allPlaces(state.doc, []).flatMap((p) => (CLASS[p.kind] ? [Decoration.inline(p.from, p.to, { class: CLASS[p.kind]!, "data-mark": p.kind })] : []));
        return DecorationSet.create(state.doc, decos);
      },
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
      <textarea id={`${id}-what`} rows={2} value={note} placeholder={t.actions.noteWhatHint} maxLength={500}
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

export function MarkActions({ place, more, editable, onNext, onRemove, onLink, sources, onSource, onAskSource, entry, onShowSource, onGoOn, plainOffer, recent, onNewSource, holeNote, via }: {
  place: Place; more: boolean; editable: boolean; onNext: () => void; onRemove: () => void; onLink: () => void;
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
  /** ED-CIJELI (r.524): "Dodaj novi izvor…" opens the new source dialog (with the typed author and year); without it the Literatura group opens. */
  onNewSource?: () => void;
  /** ED-CIJELI (r.525): the note fields of a "Za provjeru" mark. */
  holeNote?: { initial: HoleNote; keepable: boolean; onSave: (note: HoleNote) => boolean };
  /** ED-CIJELI (prototype sources2.js): "Citirano prema" of a linked citation; `onSave` is absent where the text cannot be written. */
  via?: { initial: string; inner: string; onSave?: (via: string) => boolean };
}) {
  const hole = place.kind === "hole";
  const plain = place.kind === "plain";
  if (place.kind === "cite" && entry !== undefined && onShowSource) {
    return (
      <>
        <p className={styles.entry}>{entry}</p>
        <p>{t.actions.citeEntry}</p>
        <div className={styles.actions}>
          <Button tone="quiet" onClick={onShowSource}>{t.actions.showSource}</Button>
          {editable && onGoOn && <Button onClick={onGoOn}>{t.actions.goOn}</Button>}
        </div>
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
        {recent && recent.length > 0 && <><p>{t.actions.recentSources}</p><ul>{recent.map((s) => (
          <li key={s.id}><Button tone="quiet" onClick={() => onSource(s.id)}>{s.label}</Button></li>))}</ul></>}
        {sources.length > 0 && (recent && recent.length > 0
          ? <details><summary>{t.actions.allSources(sources.length)}</summary><ul>{sources.map((s) => (
            <li key={s.id}><Button tone="quiet" onClick={() => onSource(s.id)}>{s.label}</Button></li>))}</ul></details>
          : <><p>{t.actions.allSources(sources.length)}</p><ul>{sources.map((s) => (
            <li key={s.id}><Button tone="quiet" onClick={() => onSource(s.id)}>{s.label}</Button></li>))}</ul></>)}
        <div className={styles.actions}>
          <Button tone="quiet" onClick={onNewSource ?? onLink}>{t.actions.newSource}</Button>
          {more && <Button tone="quiet" onClick={onNext}>{t.actions.next}</Button>}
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
          {more && <Button tone="quiet" onClick={onNext}>{t.actions.next}</Button>}
        </div>
      </>
    );
  }
  return (
    <>
      {hole && <p><b>{t.actions.holeTitle}</b></p>}
      <p>{t.explain[place.kind]}</p>
      {hole && editable && holeNote && <HoleNoteFields key={`${place.from}:${place.to}`} initial={holeNote.initial} keepable={holeNote.keepable} onSave={holeNote.onSave} />}
      {(more || ((hole || plain) && editable)) && (
        <div className={styles.actions}>
          {hole && editable && <Button onClick={onRemove}>{t.actions.checked}</Button>}
          {hole && editable && onAskSource && <Button tone="quiet" onClick={onAskSource}>{t.actions.askSource}</Button>}
          {plain && editable && <Button onClick={onLink}>{t.actions.link}</Button>}
          {more && <Button tone="quiet" onClick={onNext}>{t.actions.next}</Button>}
        </div>
      )}
    </>
  );
}

/** The device store for the notes beside marks and the recent sources; null where the browser gives none. */
function deviceStore(): Storage | null {
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
}

export function MarksHost({ workId = "" }: { workId?: string } = {}) {
  const editor = useLocalEditor();
  const [legend, setLegend] = useState(false);
  const [pick, setPick] = useState<{ x: number; y: number; at: Place[]; cite?: CitePick } | null>(null);
  const [width, setWidth] = useState(() => (typeof window === "undefined" ? 0 : window.innerWidth));
  // ED-126: "Procjena stranica u rubu" from the view menu.
  const [pagesOn, setPagesOn] = useState(false);
  useEffect(() => { setPagesOn(readPageEstimate()); return watchPageEstimate(setPagesOn); }, []);
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!editor || editor.isDestroyed || !pagesOn) return;
    const bump = (p: { transaction: { docChanged: boolean } }) => { if (p.transaction.docChanged) setTick((n) => n + 1); };
    editor.on("transaction", bump);
    return () => { editor.off("transaction", bump); };
  }, [editor, pagesOn]);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.registerPlugin(marksPlugin());
    // ED-45: the ghost text of an empty paragraph; none while the text cannot be written.
    editor.registerPlugin(ghostPlugin(() => editor.isEditable, styles.ghost ?? ""));
    return () => { if (!editor.isDestroyed) { editor.unregisterPlugin(KEY); editor.unregisterPlugin(GHOST_KEY); } };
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

  // Recomputed on every change of the text and of the comment highlight; a cursor move changes neither.
  const [places, setPlaces] = useState<Place[]>([]);
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const read = () => {
      const next = allPlaces(editor.state.doc, commentRanges(editor), adviceRanges(editor.state));
      setPlaces((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    read();
    editor.on("transaction", read);
    return () => { editor.off("transaction", read); };
  }, [editor]);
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
      if (cite) { setPick({ x: event.clientX, y: event.clientY + 12, at: [cite.place], cite }); return; }
      setPick(at.length ? { x: event.clientX, y: event.clientY + 12, at } : null);
    };
    dom.addEventListener("click", onClick);
    return () => dom.removeEventListener("click", onClick);
  }, [editor, places]);
  useEffect(() => {
    if (!pick) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setPick(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pick]);
  // ED-60: "Što znače oznake" opens from the view menu (dialog-request), as in the prototype.
  useDialogRequest("marks", () => setLegend(true), !!editor && !editor.isDestroyed);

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
  const host = editor.view.dom.parentElement;
  const base = host?.getBoundingClientRect();
  // Not "top": the no-direct-api guard reads a bare `top` as the window alias.
  const topOf = (pos: number) => {
    try { return editor.view.coordsAtPos(pos).top - base!.top; } catch { return null; }
  };
  const dots = !host || !base || !showGutter(width) ? [] : gutterDots(places, topOf);
  const pageMarks = !pagesOn || !host || !base || !showGutter(width) ? []
    : pageStarts(editor.state.doc).map((p) => ({ ...p, y: topOf(p.pos) })).filter((p) => p.y !== null);

  // ED-60 (Ductus#2058 c.7187555639): no counter bar under the editor, as in the prototype, whose
  // counts are in the review; the jump to the next mark of a kind is the popover's "Sljedeće mjesto ›".
  return (
    <>
      {host && dots.length + pageMarks.length > 0 ? createPortal(
        <div className={styles.gutter} aria-hidden="true" data-gutter="" aria-label={t.gutter}>
          {pageMarks.map((p) => (
            <span key={`page:${p.page}`} className={styles.page} data-page-estimate={p.page} title={t.pages.title}
              style={{ top: p.y! }}>{t.pages.mark(p.page)}</span>
          ))}
          {dots.map((d) => (
            <button key={`${d.place.kind}:${d.place.from}`} type="button" tabIndex={-1}
              className={`${styles.dot} ${d.kind === "cmt" ? styles.dotCmt : styles.dotHole}`}
              style={{ top: d.y, left: -22 - d.offset }} onClick={() => go(d.place)} />
          ))}
        </div>, host) : null}
      {pick ? (
        <div className={styles.pick} role="dialog" aria-label={pick.at.length > 1 ? t.here : pick.at[0]!.name} style={{ left: Math.min(pick.x, window.innerWidth - 340), "top": pick.y }}>
          <h3>{pick.at.length > 1 ? t.here : pick.at[0]!.name}</h3>
          {pick.at.length > 1 ? (
            <ul>{pick.at.map((p) => (
              <li key={`${p.kind}:${p.from}`}>
                <Button tone="quiet" onClick={() => go(p)}>{p.name} <span className={styles.level}>, {t.levelNames[p.level]}, {t.open}</span></Button>
              </li>))}
            </ul>
          ) : <MarkActions place={pick.at[0]!} more={hasNext(places, pick.at[0]!.kind)}
                editable={editor.isEditable} onNext={() => jump(pick.at[0]!.kind)} onRemove={() => remove(pick.at[0]!)}
                onLink={() => { setPick(null); requestPanel("sources"); }}
                onNewSource={() => { const p = pick.at[0]!; const offer = p.kind === "plain" ? plainSources(editor.state.doc, p) : undefined; newSource(p, offer ? { author: offer.author, ...(offer.year ? { year: offer.year } : {}) } : undefined); }}
                plainOffer={pick.at[0]!.kind === "plain" && editor.isEditable ? plainSources(editor.state.doc, pick.at[0]!) : undefined}
                sources={holeNeedsSource(editor.state.doc, pick.at[0]!) ? holeSourceGroups(editor.state.doc, pick.at[0]!, workId ? readRecent(deviceStore(), workId) : []).rest : undefined}
                recent={holeNeedsSource(editor.state.doc, pick.at[0]!) ? holeSourceGroups(editor.state.doc, pick.at[0]!, workId ? readRecent(deviceStore(), workId) : []).recent : undefined}
                holeNote={pick.at[0]!.kind === "hole" && workId ? {
                  initial: readHoleNote(deviceStore(), workId, holeContext(editor.state.doc, pick.at[0]!)), keepable: canKeepHoleNote(deviceStore()),
                  onSave: (n) => saveHoleNote(deviceStore(), workId, holeContext(editor.state.doc, pick.at[0]!), n) } : undefined}
                onSource={(id) => { const p = pick.at[0]!; setPick(null); linkHoleToSource(editor, p, id); }}
                onAskSource={() => { const p = pick.at[0]!; setPick(null); askSourceInstead(editor, p); }}
                entry={pick.cite?.entry}
            via={pick.cite?.canVia ? { initial: pick.cite.via, inner: citeInner((editor.view.nodeDOM(pick.cite.place.from) as Element | null)?.getAttribute?.("data-cite-label") ?? "", pick.cite.via), onSave: (v) => { const tr = setCitationVia(editor.state, pick.cite!.place.from, v); if (!tr) return false; editor.view.dispatch(tr); setPick(null); return true; } } : undefined}
                onShowSource={pick.cite ? () => { const c = pick.cite!; setPick(null); showInLiterature(c.entry); } : undefined}
                onGoOn={pick.cite ? () => { const c = pick.cite!; setPick(null); editor.chain().setTextSelection(c.place.to).focus().run(); } : undefined} />}
          <Button tone="quiet" onClick={() => setPick(null)}>{t.close}</Button>
        </div>
      ) : null}
      <Dialog open={legend} title={t.legend.title} onClose={() => setLegend(false)}
        actions={<Button onClick={() => setLegend(false)}>{t.close}</Button>}>
        <p>{t.legend.intro}</p>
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
