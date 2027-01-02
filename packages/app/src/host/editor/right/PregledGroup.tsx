"use client";

// WEB-2127 (paritet, desni panel): the group "Pregled" of the right panel with
// its three views, Nacrt (with "Poslušaj"), Pojmovnik and Provjere, and the
// scope "Ovo poglavlje" / "Cijeli rad" (prototype right.js, INVENTAR §3.1).
// Provjere is the existing ReviewPanel (it keeps its own chapter picker and
// "nije greška" marks). Institutional text fixes use the confirmed writer boundary.
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import { Button, Chip, Dialog, TextField } from "@ductura/ui";
import { OglScope } from "@/components/editor/ogl-dialog/parts";
import { Row } from "@/components/editor/panels/parts";
import { useLocalIsolatedEditIfAny, type useLocalEditor } from "@/components/editor/LocalDocument";
import { type CommitFix, commitFixWithPoint } from "../fix-checkpoint/fix-checkpoint";
import { listsStartWholeWork } from "@/components/editor/layout-prefs/preferences";
import { useEditorRead } from "@/components/editor/use-editor-read";

import { closeDrawer } from "../../../../../../src/components/editor/layout-prefs/open-panel";
import { jumpToBlock as jumpInEditor, jumpToNextHole, jumpToRange } from "./jump";
import { readReviewDoc, type ReviewDoc } from "../../../../../../src/components/editor/review/model";
import { createReadAloud, READ_ALOUD_MAX_RATE, READ_ALOUD_MIN_RATE, type ReadAloudController, type ReadAloudState } from "../read-aloud/controller";
import { readAloudSupported } from "../read-aloud/support";
import { readAloudHr } from "../read-aloud/messages.hr";
import { readAloudRate } from "../reading-settings/rate-store";
import { messagesHr } from "@/lib/i18n/messages.hr";
import { wordRangeHr } from "../../../../../../src/lib/i18n/length-line";
import { listProofs } from "../../../../../../src/client/source-proofs";
import { tiptapToCanonicalV4, tiptapToCanonicalV5 } from "../../../../../editor-core/src/editor/interop-v4.ts";
import { isEditorV5 } from "../../../../../editor-core/src/editor/extensions-v5.ts";
import type { EvidenceBySource } from "../stem/quote-check";
import { loadQuoteEvidence, quotedSources } from "./quote-evidence";
import { onPregledView, onPregledWholeWork, requestPregledView, takePregledView, takePregledWholeWork, type PregledView } from "./pregled-view";
import { WorkDigestButton } from "./WorkDigest";

import { countersHr as c, pregledHr as t, thousands } from "./messages.hr";
import { consistency, nextUse, numbersWithoutSource, quotations, repeatedWords, seams, sentenceStarts } from "./pregled-tools";
import nacrt from "./Nacrt.module.css";
import tabs from "./PregledTabs.module.css";
import v from "./PregledViews.module.css";
import { useSettledValue, ViewShownContext } from "./use-settled-value";
import { HomeRow, HomeTools } from "./HomeTools";
import { useWorkPageFormat } from "../page-format/use-work-page-format";
import { rowRulesOf } from "../rules/requirements-check/model";
import { ProvjeraHome, type ProvjeraGroup } from "./ProvjeraHome";
import { requestDialog } from "../../../../../../src/components/editor/commands/dialog-request";
import { requestPanel } from "../../../../../../src/components/editor/layout-prefs/open-panel";
import { requestRevisionAction } from "../../../../../../src/components/editor/review/revision-action.ts";
import {
  abbreviations, addTerm, chapterAt, chapterScope, rangeStanding, scopeAndWholeCounts, frequentWords, listenText, loadTerms, nextTermPlace, outlineRows, removeTerm, saveTerms, scopeRange, termCounts,
  WHOLE, MAX_DEFINITION_LENGTH, MAX_TERM_LENGTH, type PregledScope, type Term, type TermStorage,
} from "./pregled-model";
import { blockTextAt, sentenceShape } from "./sentence-shape";

// IDE-B1: keep the detailed checks out of the initial Pregled view.
const FrequentMistakes = lazy(() => import("./FrequentMistakes"));
const PersonalDataCheck = lazy(() => import("./PersonalDataCheck"));
const ReviewPanel = lazy(() => import("../../../../../../src/components/editor/review/ReviewPanel").then((m) => ({ default: m.ReviewPanel })));
const TextFixesPanel = lazy(() => import("../../../../../../src/components/editor/text-fixes/TextFixesPanel").then((m) => ({ default: m.TextFixesPanel })));
const QuoteReviewCard = lazy(() => import("../stem/QuoteReviewCard"));
const LektaDocxCheckLive = lazy(() => import("../lekta-docx/LektaDocxCheck").then((m) => ({ default: m.LektaDocxCheckLive })));
const OwnSourcesCheck = lazy(() => import("../own-sources/OwnSourcesCheck"));
const TableNumbers = lazy(() => import("../table-numbers/TableNumbers"));

type Editor = NonNullable<ReturnType<typeof useLocalEditor>>;
// ED-73, ED-74: "oblik" and the five sub views are views of this group only; the Prikaz menu (pregled-view) asks for the first three.
type View = PregledView | "pocetak" | "savovi" | "ponavljanja" | "dosljednost" | "brojke" | "navodi";
const VIEWS: readonly View[] = ["pocetak", "nacrt", "upute", "pojmovnik", "provjere", "oblik", "savovi", "ponavljanja", "dosljednost", "brojke", "navodi"];

// As in the sample work, going to a place closes the window the list is in, then the cursor goes there: a modal window keeps
// the page behind it inert, and closing it hands the focus back to its opener, so the jump has to come after the close.
let closeWindow: (() => void) | null = null;
function leaveWindow(): void {
  const close = closeWindow;
  if (close) flushSync(close);
}
/** The same for a list that puts the cursor itself: on a phone the panel under the window covers the sheet too. */
function toSheet(): void {
  leaveWindow();
  closeDrawer();
}
function jumpToBlock(editor: Editor, pos: number): boolean {
  leaveWindow();
  return jumpInEditor(editor, pos);
}

function ReviewFixes({ editor, documentId, enabledCheckIds, personal, commitPersonal }: {
  editor: Editor; documentId: string; enabledCheckIds: readonly string[] | null; personal: boolean; commitPersonal: CommitFix | undefined;
}) {
  const isolated = useLocalIsolatedEditIfAny();
  // Only personal documents may dispatch directly. A missing writer must stop an institutional fix.
  const commitFix = useMemo(() => personal ? commitPersonal : commitFixWithPoint(editor, documentId, isolated),
    [personal, commitPersonal, editor, documentId, isolated]);
  return <TextFixesPanel editor={editor} documentId={documentId} enabledCheckIds={enabledCheckIds}
    commitFix={commitFix} onJump={(pos) => { jumpToBlock(editor, pos); }} />;
}

const openGroup = (id: ProvjeraGroup): void => {
  if (id === "work") requestPanel("comments"); // the Mentor tab is the "comments" group (StudentDock maps mentor to comments)
  else if (id === "pageFormat") requestDialog("pageFormat");
  else if (id === "rehearsal") requestRevisionAction("rehearsal");
};

const browserStorage =(): TermStorage | null => { try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; } };

export function PregledGroup({ editor, documentId, assignmentId, enabledCheckIds = null, wordRange = null, abstractMax = null, upute, personal = false, commitPersonal }: {
  /**
   * ED-CIJELI B24/B42 (prototype right.js `pre [nacrt, upute]`): the "Upute" card, a view of this group, not a tab of its own.
   * It stays mounted while another view shows, so the number of findings that block the submission stays on the tab.
   */
  upute?: ReactNode;
  /** The assignment's word range (student.assignment-requirements.get); null when it was not read. */
  wordRange?: { readonly min: number | null; readonly max: number | null } | null;
  /** ED-POB-23: from the assignment's faculty profile. */
  abstractMax?: { readonly hr: number | null; readonly en: number | null } | null;
  editor: Editor | null | undefined;
  documentId: string;
  /** The work's assignment; without it the quote check (ED-40) is not shown. */
  assignmentId?: string;
  /** A text of one's own on this device (a skica): nothing about a mentor or a submission is offered. */
  personal?: boolean;
  /** R-139: how a personal document takes a fix, so that the text before it is kept first. */
  commitPersonal?: CommitFix;
  /** Check ids the institution enabled; null when none were read (every check of this build runs). */
  enabledCheckIds?: readonly string[] | null;
}) {
  // The panel is the sample's "Provjera" pane; every other view (the tools, the lists, Upute) opens as a window of the sample's style.
  const [requested] = useState<View | null>(() => takePregledView());
  const [view, setViewState] = useState<View>(requested ?? "pocetak");
  const [more, setMore] = useState(requested !== null);
  const setView = (next: View) => { setViewState(next); setMore(true); };
  const closeMore = () => { setMore(false); setViewState("pocetak"); };
  const closeMoreRef = useRef(closeMore);
  closeMoreRef.current = closeMore;
  useEffect(() => {
    const close = () => closeMoreRef.current();
    closeWindow = close;
    return () => { if (closeWindow === close) closeWindow = null; };
  }, []);
  useEffect(() => onPregledView((next) => { setViewState(next); setMore(true); }), []);
  // Upute stays mounted whether or not the window shows it (the tab count reads it): one container moves between the hidden holder and the window.
  const uputeBox = useMemo(() => (typeof document === "undefined" ? null : document.createElement("div")), []);
  const attachUpute = (el: HTMLElement | null) => { if (el && uputeBox && uputeBox.parentNode !== el) el.appendChild(uputeBox); };
  // ED-116: "Popisi prvo pokazuju" in the right panel's settings chooses where the lists open.
  const [wholeWork, setWholeWork] = useState(() => takePregledWholeWork() || listsStartWholeWork());
  useEffect(() => onPregledWholeWork(() => setWholeWork(true)), []);
  const snapshot = useEditorSnapshot(editor);
  const { read: rulesRead } = useWorkPageFormat(personal ? undefined : assignmentId, null);
  const rules = useMemo(() => rowRulesOf(rulesRead), [rulesRead]);
  const doc = useMemo(() => (snapshot ? readReviewDoc(snapshot.doc) : null), [snapshot?.doc]); // eslint-disable-line react-hooks/exhaustive-deps
  const uputeShown = more && view === "upute";
  const uputeCard = upute === undefined || !uputeBox ? null : createPortal(
    <div data-upute-view="" hidden={!uputeShown}><ViewShownContext.Provider value={view === "upute"}>{upute}</ViewShownContext.Provider></div>, uputeBox);
  const uputeHolder = uputeShown ? null : <div hidden ref={attachUpute} />;
  // The current view's tab is scrolled into the row when the view changes (the row scrolls sideways).
  const tabRow = useRef<HTMLDivElement>(null);
  useEffect(() => {
    tabRow.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [view, more]);
  if (!editor || !snapshot || !doc) return <><p role="status">{t.unavailable}</p>{uputeCard}{uputeHolder}</>;

  const here = chapterAt(doc, snapshot.from);
  const scope: PregledScope = wholeWork || here < 0 ? WHOLE : chapterScope(here);
  const own = view === "provjere" || view === "oblik" || view === "upute";
  const chooser = (
    <div role="group" aria-label={t.views} className={tabs.tabs} ref={tabRow}>
      {VIEWS.filter((id) => id !== "upute" || upute !== undefined)
        .map((id) => <button type="button" key={id} className={tabs.tab} aria-pressed={view === id}
          onClick={() => setView(id)}>{t[id]}</button>)}
    </div>
  );
  return (
    <section aria-label={t.title} data-pregled="">
      {/* The sample's "Provjera" pane (faculties.js checkPane); everything else is in the window below. */}
      <div data-ogl="">
        <ProvjeraHome doc={doc} pmDoc={snapshot.doc} wordRange={wordRange} restMs={ANALYSIS_REST_MS} onOpen={setView} onOpenGroup={openGroup} onNextHole={() => { jumpToNextHole(editor); }} rules={rules} personal={personal} />
        <Row icon="ListChecks" title={t.allTools} onClick={() => setView("pocetak")} />
      </div>
      {uputeHolder}
      {uputeCard}
      <Dialog open={more} sheet title={t.allTools} onClose={closeMore} actions={<Button tone="quiet" onClick={closeMore}>{t.close}</Button>}>
        <OglScope />
        {more && <div data-pregled-window="" className={tabs.window}>
      {chooser}
      {!own && <>
        <div role="group" aria-label={t.scope} className={v.scope}>
          <Chip pressed={!wholeWork} onClick={() => setWholeWork(false)}>{t.scopeChapter}</Chip>
          <Chip pressed={wholeWork} onClick={() => setWholeWork(true)}>{t.scopeWork}</Chip>
        </div>
        {!wholeWork && <Button tone="quiet" data-scope-whole-link="" onClick={() => setWholeWork(true)}>{t.wholeWorkChecks}</Button>}
        {here < 0 && !wholeWork && <p role="status" className="rpwhere">{t.noChapter}</p>}
        {here >= 0 && !wholeWork && <p className="rpwhere" data-scope-where="">{doc.chapters[here]!.number} {doc.chapters[here]!.title}</p>}
      </>}
      {uputeShown && <div ref={attachUpute} />}
      {view === "pocetak" && <Pocetak doc={doc} from={snapshot.from} wholeWork={wholeWork} documentId={documentId} onOpen={setView} wordRange={wordRange} />}
      {view === "nacrt" && <Nacrt editor={editor} doc={doc} scope={scope} />}
      {view === "pojmovnik" && <Pojmovnik editor={editor} doc={doc} scope={scope} workId={documentId} />}
      {view === "savovi" && <Savovi editor={editor} doc={doc} scope={scope} />}
      {view === "ponavljanja" && <Ponavljanja editor={editor} doc={doc} scope={scope} />}
      {view === "dosljednost" && <Dosljednost editor={editor} doc={doc} scope={scope} />}
      {view === "brojke" && <Brojke editor={editor} doc={doc} pmDoc={snapshot.doc} scope={scope} />}
      {view === "navodi" && <Navodi editor={editor} doc={doc} scope={scope} />}
      {view === "oblik" && <OblikRecenica text={blockTextAt(doc, snapshot.from)} />}
      {view === "provjere" && <div className={v.view}>
        <Suspense fallback={<p role="status">{messagesHr.workspace.panelLoading}</p>}>
          <ReviewPanel editor={editor} documentId={documentId} enabledCheckIds={enabledCheckIds} wordRange={wordRange ?? undefined} abstractMax={abstractMax} beforeJump={toSheet} onOpenFinding={() => { requestPanel("review"); requestPregledView("provjere"); }} />
          {!personal && assignmentId && editor.isEditable && <FrequentMistakes key={`mistakes:${documentId}`} documentId={documentId} doc={doc} enabledCheckIds={enabledCheckIds} />}
          <PersonalDataCheck key={documentId} doc={snapshot.doc} onJump={pos => {
            if (!editor.isDestroyed && editor.state.doc === snapshot.doc) jumpToBlock(editor, pos);
          }} />
          <ReviewFixes editor={editor} documentId={documentId} enabledCheckIds={enabledCheckIds} personal={personal} commitPersonal={commitPersonal} />
          {assignmentId !== undefined && <QuoteCheck editor={editor} pmDoc={snapshot.doc} assignmentId={assignmentId} />}
          <OwnSourcesCheck editor={editor} doc={snapshot.doc} onShow={(range) => { leaveWindow(); jumpToRange(editor, range); }} />
          {/* It reads the Word file of a saved work, which a text on this device does not have. */}
          {!personal && <LektaDocxCheckLive editor={editor} documentId={documentId} assignmentId={assignmentId} onJump={(pos) => { jumpToBlock(editor, pos); }} />}
        </Suspense>
      </div>}
      {!own && <CountersFold doc={doc} scope={scope} wordRange={wordRange} />}
        </div>}
      </Dialog>
    </section>
  );
}

/**
 * ED-40 (P2-11): "Navodi prema izvoru" under Provjere. Only a work in schema v4 has the quotes and citations
 * the check reads; the notes of the quoted sources come through student.source-proofs.get (option 1).
 */
function QuoteCheck({ editor, pmDoc, assignmentId }: { editor: Editor; pmDoc: Editor["state"]["doc"]; assignmentId: string }) {
  const doc = useMemo(() => {
    const read = isEditorV5(editor) ? tiptapToCanonicalV5(editor.getJSON()) : tiptapToCanonicalV4(editor.getJSON());
    // A v5 text has the v4 blocks the check reads; its list level, alignment and strike do not change a quote.
    return read.ok ? read.doc : null;
  }, [editor, pmDoc]); // eslint-disable-line react-hooks/exhaustive-deps
  const key = doc === null ? "" : quotedSources(doc).join(",");
  const [evidence, setEvidence] = useState<{ for: string; read: EvidenceBySource | null } | null>(null);
  useEffect(() => {
    if (doc === null) return;
    let live = true;
    void loadQuoteEvidence(key === "" ? [] : key.split(","), (sourceId) => listProofs(assignmentId, sourceId))
      .then((read) => { if (live) setEvidence({ for: key, read }); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignmentId, key]);
  if (doc === null) return <p data-quote-check-v4="">{t.quoteCheckNeedsV4}</p>;
  return <QuoteReviewCard doc={doc} evidence={evidence !== null && evidence.for === key ? evidence.read : null} />;
}

/** ED-73: "Oblik rečenica", one bar per sentence of the paragraph at the cursor (prototype features.js `bars`). */
function OblikRecenica({ text }: { text: string | null }) {
  const bars = text === null ? [] : sentenceShape(text);
  return (
    <div data-oblik-recenica="" className={v.view}>
      <p className={v.intro}>{t.shapeIntro}</p>
      {bars.length === 0 ? <p role="status" className={v.empty}>{t.shapeEmpty}</p> : (
        <ol aria-label={t.shapeList} className={v.bars}>
          {bars.map((bar) => (
            <li key={bar.index} aria-label={t.shapeBar(bar.index + 1, bar.words, bar.long)} data-long={bar.long ? "" : undefined}>
              <i aria-hidden="true" className={v.bar} style={{ width: `${bar.width}%` }} />
              <span aria-hidden="true" style={{ fontVariantNumeric: "tabular-nums" }}>{bar.words}</span>
            </li>
          ))}
        </ol>
      )}
      <p className={v.intro}>{t.shapeHint}</p>
    </div>
  );
}

type Snapshot = { doc: Editor["state"]["doc"]; from: number } | null;
const snapshotOf = (editor: Editor): Snapshot => ({ doc: editor.state.doc, from: editor.state.selection.from });
const sameSnapshot = (a: Snapshot, b: Snapshot) => a === b || (!!a && !!b && a.doc === b.doc && a.from === b.from);

/**
 * The document and the cursor of the open editor: a move of the cursor at once, a change of the text once typing
 * pauses, since the views rebuild their model of the whole work from it (Daniel 7. 12.: letters lagged).
 */
function useEditorSnapshot(editor: Editor | null | undefined): Snapshot {
  return useEditorRead<Snapshot>(editor, snapshotOf, null, sameSnapshot);
}

const RATES = [READ_ALOUD_MIN_RATE, 1, 1.25, READ_ALOUD_MAX_RATE] as const;

function Nacrt({ editor, doc, scope }: { editor: Editor; doc: NonNullable<ReturnType<typeof readReviewDoc>>; scope: PregledScope }) {
  const rows = useMemo(() => outlineRows(doc, scope), [doc, scope]);
  const text = useMemo(() => listenText(doc, scope), [doc, scope]);
  const [state, setState] = useState<ReadAloudState>("idle");
  const [supported, setSupported] = useState<boolean | null>(null);
  const [rate, setRate] = useState<number>(() => readAloudRate());
  const [note, setNote] = useState("");
  const reader = useRef<ReadAloudController | null>(null);
  useEffect(() => {
    setSupported(readAloudSupported());
    const controller = createReadAloud({ onStateChange: setState }, undefined, rate);
    reader.current = controller;
    return () => { reader.current = null; controller.stop(); };
  }, []);
  // A different scope is a different text: the reading of the old one stops.
  useEffect(() => { reader.current?.stop(); setNote(""); }, [scope]);

  const active = state === "reading" || state === "paused";
  const toggle = () => {
    const controller = reader.current;
    if (!controller) return;
    if (active) { controller.stop(); return; }
    const started = controller.start(text);
    setNote(started ? "" : controller.voiceMissing ? readAloudHr.status.noVoice : t.listenEmpty);
  };
  const pauseOrResume = () => { if (state === "paused") reader.current?.resume(); else reader.current?.pause(); };
  const changeRate = (value: string) => { const next = Number(value); setRate(next); reader.current?.setRate(next); };
  return (
    <div className={v.view}>
      <p className={v.intro}>{t.nacrtIntro}</p>
      {supported
        ? (
          <div className={v.wrap}>
            <Button tone="quiet" aria-pressed={active} onClick={toggle}>{active ? t.listenStop : t.listen}</Button>
            {active && <Button tone="quiet" aria-pressed={state === "paused"} onClick={pauseOrResume}>{state === "paused" ? t.listenResume : t.listenPause}</Button>}
            <label className={v.rate}>{t.listenRate}{" "}
              <select value={rate} onChange={(e) => changeRate(e.currentTarget.value)}>
                {RATES.map((r) => <option key={r} value={r}>{t.listenRateValue(r)}</option>)}
              </select>
            </label>
          </div>
        )
        : supported === false && <p role="status">{t.listenUnsupported}</p>}
      {supported && <p className={v.note}>„{t.listen}” {scope.kind === "chapter" ? t.listenChapter : t.listenWork}. {t.listenLocal}</p>}
      {note && <p role="status">{note}</p>}
      {rows.length === 0 ? <p className={v.empty}>{t.nacrtEmpty}</p> : (
        <ol className={nacrt.list} data-nacrt>
          {rows.map((row, i) => (
            <li key={row.key}>
              {row.chapter !== null && row.chapter !== rows[i - 1]?.chapter && <strong className={nacrt.heading}>{row.chapter}</strong>}
              <button type="button" className={nacrt.row} onClick={() => jumpToBlock(editor, row.pos)}>
                {row.shown}
                {row.long && <span className={nacrt.tag} title={t.longFirst(row.words)}>{t.longFirstTag(row.words)}</span>}
                <span className={nacrt.meta}>
                  <span>{t.words(row.paragraphWords)}</span>
                  <span>{t.citations(row.citations)}</span>
                  {row.flags.map((flag) => <span key={flag} className={nacrt.flag}>{t.flags[flag]}</span>)}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function Pojmovnik({ editor, doc, scope, workId }: { editor: Editor; doc: NonNullable<ReturnType<typeof readReviewDoc>>; scope: PregledScope; workId: string }) {
  const [storage] = useState(browserStorage);
  const where = (name: string) => {
    const pos = nextTermPlace(doc, scope, name, editor.state.selection.from);
    if (pos !== null) jumpToBlock(editor, pos);
  };
  const [terms, setTerms] = useState<Term[]>([]);
  const [term, setTerm] = useState("");
  const [definition, setDefinition] = useState("");
  const [problem, setProblem] = useState<"duplicate" | "full" | "storage" | null>(null);
  useEffect(() => { setTerms(loadTerms(storage, workId)); }, [storage, workId]);

  const counts = useMemo(() => termCounts(doc, scope, terms.map((x) => x.term)), [doc, scope, terms]);
  const frequent = useMemo(() => frequentWords(doc, scope), [doc, scope]);
  const abbrs = useMemo(() => abbreviations(doc, scope), [doc, scope]);

  const commit = (next: Term[]) => { setTerms(next); setProblem(saveTerms(storage, workId, next) ? null : "storage"); };
  const add = (name: string, meaning: string) => {
    const result = addTerm(terms, name, meaning);
    if (!result.ok) { if (result.reason !== "empty") setProblem(result.reason); return false; }
    commit(result.terms);
    return true;
  };
  return (
    <div className={v.view}>
      <p className={v.intro}>{t.glossaryIntro}</p>
      <form className={v.form} onSubmit={(e) => { e.preventDefault(); if (add(term, definition)) { setTerm(""); setDefinition(""); } }}>
        <TextField label={t.termLabel} maxLength={MAX_TERM_LENGTH} value={term} onChange={(e) => setTerm(e.target.value)} />
        <TextField label={t.definitionLabel} maxLength={MAX_DEFINITION_LENGTH} value={definition} onChange={(e) => setDefinition(e.target.value)} />
        <Button type="submit" tone="quiet">{t.add}</Button>
      </form>
      {problem && <p role="status" className={v.intro}>{problem === "duplicate" ? t.duplicate : problem === "full" ? t.maxTerms : t.storageOff}</p>}
      <h3>{t.termsTitle}</h3>
      {terms.length === 0 ? <p className={v.empty}>{t.noTerms}</p> : (
        <ul className={v.list}>
          {terms.map((x) => (
            <li key={x.term} className={v.item}>
              <strong>{x.term}</strong>{x.definition && <> — {x.definition}</>}
              <br /><small>{counts[x.term] ? t.termCount(counts[x.term]!) : t.termAbsent}</small>{" "}
              {counts[x.term] ? <Button tone="quiet" aria-label={t.termWhereLabel(x.term)} onClick={() => where(x.term)}>{t.termWhere}</Button> : null}{" "}
              <Button tone="quiet" aria-label={`${t.remove}: ${x.term}`} onClick={() => commit(removeTerm(terms, x.term))}>{t.remove}</Button>
            </li>
          ))}
        </ul>
      )}
      <h3>{t.frequent}</h3>
      {frequent.length === 0 ? <p className={v.empty}>{t.frequentEmpty}</p> : <ul className={v.list}>{frequent.map((f) => <li key={f.word} className={v.item}>{f.word} <small className={v.chip}>{t.times(f.count)}</small></li>)}</ul>}
      <h3>{t.abbreviations}</h3>
      {abbrs.length === 0 ? <p className={v.empty}>{t.abbreviationsEmpty}</p> : (
        <ul className={v.list}>
          {abbrs.map((a) => (
            <li key={a.abbreviation} className={v.item}>
              {a.abbreviation} <small className={v.chip}>{t.times(a.count)}</small>{" "}
              {!terms.some((x) => x.term === a.abbreviation) && <Button tone="quiet" aria-label={`${t.abbreviationAdd}: ${a.abbreviation}`} onClick={() => add(a.abbreviation, "")}>{t.abbreviationAdd}</Button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ED-74: the five tools of the prototype's Pregled (tools.js, review2.js). Each row jumps to its paragraph.
type ToolProps = { editor: Editor; doc: ReviewDoc; scope: PregledScope };

function Savovi({ editor, doc, scope }: ToolProps) {
  const list = useMemo(() => seams(doc, scope), [doc, scope]);
  const side = (label: string, s: { sentence: string | null; pos: number | null }) => <>
    <h4>{label}</h4>
    {s.sentence !== null && s.pos !== null
      ? <button type="button" className={v.quote} onClick={() => jumpToBlock(editor, s.pos!)}>{s.sentence}</button>
      : <p className={v.intro}>{t.seamNoText}</p>}
  </>;
  return (
    <div className={v.view}>
      <p className={v.intro}>{t.seamIntro}</p>
      {list.length === 0 ? <p className={v.empty}>{t.seamNone}</p> : list.map((seam) => (
        <div key={seam.key} data-seam="" className={v.box}>
          {side(t.seamEnd(seam.end.chapter), seam.end)}
          {side(t.seamStart(seam.start.chapter), seam.start)}
        </div>
      ))}
    </div>
  );
}

function Ponavljanja({ editor, doc, scope }: ToolProps) {
  const starts = useMemo(() => sentenceStarts(doc, scope), [doc, scope]);
  const words = useMemo(() => repeatedWords(doc, scope), [doc, scope]);
  const find = (key: string) => {
    const pos = nextUse(doc, key, editor.state.selection.from);
    if (pos !== null) jumpToBlock(editor, pos);
  };
  return (
    <div className={v.view}>
      <p className={v.intro}>{t.repIntro}</p>
      <h3>{t.repStarts}</h3>
      {starts.length === 0 ? <p className={v.empty}>{t.repStartsNone}</p> : (
        <ul className={v.list}>
          {starts.map((s) => (
            <li key={s.word}>
              <button type="button" className={v.row} onClick={() => jumpToBlock(editor, s.pos)}><strong>{s.word}…</strong> <small className={v.chip}>{t.repStartCount(s.count)}</small></button>
            </li>
          ))}
        </ul>
      )}
      <h3>{t.repWords}</h3>
      {words.length === 0 ? <p className={v.empty}>{t.repWordsNone}</p> : (
        <div role="group" aria-label={t.repWords} className={v.wrap}>
          {words.map((w) => <Button key={w.key} tone="quiet" title={t.repWordFind} onClick={() => find(w.key)}>{w.word} {t.times(w.count)}</Button>)}
        </div>
      )}
      <p className={v.intro}>{t.repWordsNote}</p>
    </div>
  );
}

function Dosljednost({ editor, doc, scope }: ToolProps) {
  const { mixed, consistent } = useMemo(() => consistency(doc, scope), [doc, scope]);
  return (
    <div className={v.view}>
      <p className={v.intro}>{t.dosIntro}</p>
      {mixed.length === 0 ? <p className={v.empty}>{t.dosNone}</p> : mixed.map((c) => (
        <div key={c.name} data-consistency="" className={v.box}>
          <h4>{c.name}</h4>
          <p className={v.intro}>{t.dosWays(c.forms.length)}</p>
          <ul className={v.list}>
            {c.forms.map((f) => (
              <li key={f.form}><button type="button" className={v.row} onClick={() => jumpToBlock(editor, f.pos)}><strong>{f.form}</strong> <small className={v.chip}>{t.times(f.count)}</small></button></li>
            ))}
          </ul>
        </div>
      ))}
      {mixed.length > 0 && consistent.length > 0 && <p className={v.intro}>{t.dosOk(consistent)}</p>}
    </div>
  );
}

function Brojke({ editor, doc, pmDoc, scope }: ToolProps & { pmDoc: Editor["state"]["doc"] }) {
  const rows = useMemo(() => numbersWithoutSource(doc, scope), [doc, scope]);
  const { first, end } = scopeRange(doc, scope);
  return (
    <div className={v.view}>
      <Suspense fallback={null}>
        <TableNumbers doc={pmDoc} from={doc.blocks[first]?.pos ?? 0} end={doc.blocks[end]?.pos ?? Infinity}
          now={() => (editor.isDestroyed ? null : editor.state.doc)} onShow={(range) => { leaveWindow(); jumpToRange(editor, range); }} />
      </Suspense>
      <p className={v.intro}>{t.numIntro}</p>
      {rows.length === 0 ? <p className={v.empty}>{t.numNone}</p> : (
        <ul className={v.list}>
          {rows.map((r) => (
            <li key={r.key}><button type="button" className={v.row} onClick={() => jumpToBlock(editor, r.pos)}><strong>{r.number}</strong> <span>{r.sentence}</span></button></li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Navodi({ editor, doc, scope }: ToolProps) {
  const q = useMemo(() => quotations(doc, scope), [doc, scope]);
  const row = (x: (typeof q.list)[number]) => (
    <li key={x.key}><button type="button" className={v.row} onClick={() => jumpToBlock(editor, x.pos)}><strong>{t.quoWords(x.words, x.block)}</strong> <span>{x.text}</span></button></li>
  );
  return (
    <div className={v.view}>
      <div data-quote-share="" className={v.box}>
        <h4>{t.quoShare(thousands(q.quoted), thousands(q.total))}</h4>
        <p className={v.intro}>{t.quoCount(q.list.length)}</p>
      </div>
      {q.long.length > 0 && <><h3>{t.quoLong(q.long.length)}</h3><ul className={v.list}>{q.long.map(row)}</ul></>}
      <h3>{t.quoLongest}</h3>
      {q.longest.length === 0 ? <p className={v.empty}>{t.quoNone}</p> : <ul className={v.list}>{q.longest.map(row)}</ul>}
    </div>
  );
}

/** The folded "Brojači": its content is built only while the fold is open, since the summary line is the title alone. */
function CountersFold({ doc, scope, wordRange }: { doc: ReviewDoc; scope: PregledScope; wordRange: { readonly min: number | null; readonly max: number | null } | null }) {
  const [open, setOpen] = useState(false);
  return (
    <details data-pregled-counters-fold="" className={v.fold} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{c.title}</summary>
      {open && <Counters doc={doc} scope={scope} wordRange={wordRange} />}
    </details>
  );
}

/** How long the work rests before the counters and the first screen of Pregled read it again (PERF-4). */
const ANALYSIS_REST_MS = 500;

/** ED-CIJELI plan step 7: words, characters and citations of the scope, and the whole work against the assignment's range. */
function Counters({ doc: live, scope, wordRange }: { doc: ReviewDoc; scope: PregledScope; wordRange: { readonly min: number | null; readonly max: number | null } | null }) {
  const doc = useSettledValue(live, ANALYSIS_REST_MS);
  const { scope: counts, whole } = useMemo(() => scopeAndWholeCounts(doc, scope), [doc, scope]);
  const standing = rangeStanding(whole.words, wordRange);
  const limit = standing === "under" ? (wordRange?.min ?? 0) - whole.words : standing === "over" ? whole.words - (wordRange?.max ?? 0) : 0;
  const target = wordRange === null ? null : wordRangeHr(wordRange);
  return (
    <div data-pregled-counters="" role="group" aria-label={c.title}>
      <dl>
        <dt>{c.words}</dt><dd>{thousands(counts.words)}</dd>
        <dt>{c.characters}</dt><dd>{thousands(counts.characters)}</dd>
        <dt>{c.citations}</dt><dd>{thousands(counts.citations)}</dd>
      </dl>
      {/* WEB-PREGLED-PRAZNA-STANJA: without a range from the assignment there is nothing to say about it. */}
      {target !== null && <p className="meta" data-range-standing={standing ?? "unknown"}>
        {`${c.range(target)} ${standing === "under" ? c.under(limit) : standing === "over" ? c.over(limit) : c.within}`}
      </p>}
      {scope.kind !== "work" && target !== null && <p className="meta">{c.rangeScope}</p>}
    </div>
  );
}

/**
 * ED-CIJELI plan step 7 (prototype review2.js RP.preHome): the first screen of Pregled. "Ima posla" lists the tools that
 * found something, with the count, "U redu" folds the ones that found nothing, "Za čitanje" lists the reading views.
 * Counts come from the same functions the sub views use; nothing is sent anywhere.
 */
function Pocetak({ doc, from, wholeWork, documentId, onOpen, wordRange }: { doc: ReviewDoc; from: number; wholeWork: boolean; documentId: string; onOpen: (view: View) => void; wordRange: { readonly min: number | null; readonly max: number | null } | null }) {
  return (
    <div data-pregled-home="" className={v.view}>
      <HomeTools doc={doc} from={from} wholeWork={wholeWork} documentId={documentId} restMs={ANALYSIS_REST_MS} onOpen={onOpen} />
      <h3>{t.homeRead}</h3>
      <ul>{(["nacrt", "savovi", "pojmovnik"] as const).map((id) => <HomeRow key={id} id={id} n={null} note={t.homeReadNote[id]} onOpen={onOpen} />)}</ul>
      <WorkDigestButton doc={doc} wordRange={wordRange} />
    </div>
  );
}
