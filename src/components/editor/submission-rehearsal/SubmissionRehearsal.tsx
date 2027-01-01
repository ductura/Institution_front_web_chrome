"use client";

import { REVISION_ACTION_EVENT, requestedRevisionAction } from "../review/revision-action";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type SyntheticEvent } from "react";
import { createPortal, flushSync } from "react-dom";
import { Button, Dialog } from "@ductura/ui";
import { useEditorState, type Editor } from "@tiptap/react";

import { createApi, type ApiOptions } from "@/client/api";
import { listComments, type CommentThread } from "@/client/comments";
import { watchSessionEnd } from "@/client/session-end";
import type { SessionMark } from "@/client/session-marks";
import { createAnchorPlacer } from "@/editor";
import { countTextWords } from "@/lib/i18n/length-line";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { jumpTo } from "../review/jump-to";
import { reviewMessagesHr as review } from "../review/messages.hr";
import { rowsOf } from "../review/view";
import { submissionPackageMessages as packageText } from "../submission-package/messages.hr";
import { packageRows, type PackageInput } from "../submission-package/package-rows";
import styles from "./SubmissionRehearsal.module.css";
import { beforeSubmission, declarationText, useDeclarationGate, type GateRead } from "./declaration-gate";
import { rehearsalMessagesHr as t } from "./messages.hr";
import { OglEmpty, OglIcon, OglInfoBox, OglNote, OglScope, oglStyles } from "../ogl-dialog/parts";
import { loadRequirements, rangeDetail, readRehearsal, wordsLabel, type Requirements } from "./rehearsal-model";
import { lengthNotice, lengthPlaces } from "./word-range";
import type { CompletenessCheck } from "./completeness";

export type ConsentRead =
  | { readonly kind: "given" | "withdrawn" }
  | { readonly kind: "none"; readonly required: boolean }
  | { readonly kind: "unavailable" };

/** The mentor's consent as the server holds it (work.mentor-consent.get); any failure is "unavailable", never "none". */
export async function loadMentorConsent(documentId: string, options?: ApiOptions): Promise<ConsentRead> {
  try {
    const answer = await createApi(options)("work.mentor-consent.get", {
      params: { documentId }, query: undefined, body: undefined,
    });
    if (!answer.ok || answer.status !== 200) return { kind: "unavailable" };
    const { state, requiredForSubmission } = answer.body;
    if (state === "given" || state === "withdrawn") return { kind: state };
    if (state === "none") return { kind: "none", required: requiredForSubmission };
    return { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

export type ThesisFormsRead =
  | { readonly kind: "ready"; readonly total: number; readonly accepted: number }
  | { readonly kind: "none" }
  | { readonly kind: "unavailable" };

/**
 * The thesis forms of this work as the server holds them (work.thesis-forms.get). A 404 means the work has no
 * mentorship, so there are no thesis forms ("none", the row keeps the declaration form); any other failure or
 * a wrong shape is "unavailable", never a count.
 */
export async function loadThesisForms(documentId: string, options?: ApiOptions): Promise<ThesisFormsRead> {
  try {
    const answer = await createApi(options)("work.thesis-forms.get", {
      params: { documentId }, query: undefined, body: undefined,
    });
    if (!answer.ok) return answer.status === 404 ? { kind: "none" } : { kind: "unavailable" };
    const forms: unknown = answer.status === 200 ? (answer.body as { forms?: unknown }).forms : undefined;
    if (!Array.isArray(forms) || forms.some((form) => typeof form?.state !== "string")) return { kind: "unavailable" };
    return forms.length === 0 ? { kind: "none" }
      : { kind: "ready", total: forms.length, accepted: forms.filter((form) => form.state === "accepted").length };
  } catch {
    return { kind: "unavailable" };
  }
}

/** The row "Obrasci završnog rada": what the server says of the thesis forms; none when the work has none. */
export function thesisFormsDetail(forms: ThesisFormsRead | undefined): string | undefined {
  if (forms === undefined || forms.kind === "none") return undefined;
  return forms.kind === "unavailable" ? t.thesisFormsUnavailable
    : t.thesisFormsCount.replace("{accepted}", String(forms.accepted)).replace("{total}", String(forms.total));
}

export function consentDetail(consent: ConsentRead | undefined): string {
  if (consent === undefined) return t.approvalChecking;
  if (consent.kind === "given") return t.approvalGiven;
  if (consent.kind === "withdrawn") return t.approvalWithdrawn;
  if (consent.kind === "none") return consent.required ? t.approvalNoneRequired : t.approvalNone;
  return t.approvalUnavailable;
}

/** `mark`: how the row's icon says it; "info" when not given. No supplement ever holds the submission. */
// A part that cannot be loaded (no connection, a new release) says so and leaves the rehearsal and the editor alone.
const LektaCheck = lazy(() => import("../../../../packages/app/src/host/editor/lekta-docx/LektaDocxCheck").then(
  (m) => ({ default: m.LektaDocxCheckLive }),
  () => ({ default: (() => <p role="status">{t.lektaUnavailable}</p>) as typeof import("../../../../packages/app/src/host/editor/lekta-docx/LektaDocxCheck").LektaDocxCheckLive }),
));

type Supplement = { detail: string; open?: () => void; mark?: Mark };

// A dialog's bubbling cancel event must stop before it reaches the containing drawer.
const stopDialogEvent = (event: SyntheticEvent) => event.stopPropagation();
const dialogBoundaryEvents = { onKeyDown: stopDialogEvent, onCancel: stopDialogEvent };

export type SubmissionRehearsalProps = {
  editor: Editor | null;
  assignmentId: string;
  documentId?: string;
  sessionTag: string | null;
  session?: SessionMark;
  enabledChecks?: readonly string[] | null;
  comments?: readonly CommentThread[];
  approval?: PackageInput["approval"];
  supplements?: Partial<Record<"facultyRequirements" | "uncited" | "proofs" | "forms", Supplement>>;
  onComments?: () => void;
  onPrintPreview?: () => void;
  onJumpToDocument?: () => void;
  /** The declaration's read; the server's by default (student.declaration-second.get), a recorded one in tests. */
  declarationGate?: GateRead;
};

type Mark = "ok" | "missing" | "info";
const MARK_ICON = { ok: "Check", missing: "CircleAlert", info: "Info" } as const;

/**
 * The sample's `entry(act, ok ? "Check" : ok === false ? "CircleAlert" : "Info", title, desc)` (public/ogledni-rad
 * review.js): icon, bold title over the small line. The chevron and the button only where the row leads somewhere;
 * the button's name starts with what it does and keeps the visible title.
 */
function Row({ title, children, open, mark = "info", label = `${t.open}, ${title}` }: {
  title: string; children: ReactNode; open?: () => void; mark?: Mark; label?: string;
}) {
  const body = <><OglIcon name={MARK_ICON[mark]} /><span><b>{title}</b><small>{children}</small></span></>;
  return <li>{open
    ? <button type="button" className={oglStyles.entry} aria-label={label} onClick={open}>{body}<OglIcon name="ChevronRight" size={15} /></button>
    : <div className={`${oglStyles.entry} ${styles.still}`}>{body}</div>}</li>;
}

type Finding = { readonly id: string; readonly title: string; readonly detail?: string };

/** Findings as the sample's entries: each one a button to its place in the work. */
function Findings({ label, items, empty, mark, onGo }: {
  label: string; items: readonly Finding[]; empty: string; mark: Mark; onGo: (id: string) => void;
}) {
  if (items.length === 0) return <OglEmpty>{empty}</OglEmpty>;
  return <ul className={styles.rows} aria-label={label}>{items.map((item) =>
    <Row key={item.id} title={item.title} mark={mark} label={`${review.goTo}, ${item.title}`} open={() => onGo(item.id)}>
      {item.detail}
    </Row>)}</ul>;
}

export function SubmissionRehearsal(props: SubmissionRehearsalProps) {
  return <Rehearsal key={JSON.stringify([props.assignmentId, props.sessionTag])} {...props} />;
}

function Rehearsal(props: SubmissionRehearsalProps) {
  const [open, setOpen] = useState(false);
  const editor = props.editor;
  const close = useCallback(() => setOpen(false), []);
  // ED-CIJELI D08: the Mentor card's "Proba predaje" opens this same dialog.
  useEffect(() => {
    const heard = (event: Event) => { if (requestedRevisionAction(event, "rehearsal")) setOpen(true); };
    window.addEventListener(REVISION_ACTION_EVENT, heard);
    return () => window.removeEventListener(REVISION_ACTION_EVENT, heard);
  }, []);
  if (!editor || editor.isDestroyed) return null;
  return <>
    <Button tone="quiet" aria-haspopup="dialog" onClick={() => setOpen(true)}>{t.title}</Button>
    {/* Asked for from another tab or the palette, this card is hidden: the window goes to the body, or it would open unseen. */}
    {open && createPortal(<div {...dialogBoundaryEvents}>
      <RehearsalDialog {...props} editor={editor} close={close} />
    </div>, document.body)}
  </>;
}

function RehearsalDialog({
  editor, assignmentId, documentId, session, enabledChecks = null, comments, approval,
  supplements, onComments, onPrintPreview, onJumpToDocument, close, declarationGate,
}: Omit<SubmissionRehearsalProps, "editor"> & { editor: Editor; close: () => void }) {
  const intro = useRef<HTMLDivElement>(null);
  const packageIntro = useRef<HTMLParagraphElement>(null);
  const packageButton = useRef<HTMLButtonElement>(null);
  const [showPackage, setShowPackage] = useState(false);
  const [requirements, setRequirements] = useState<Requirements>(null);
  const [loadedComments, setLoadedComments] = useState<readonly CommentThread[]>();
  const [commentsFailed, setCommentsFailed] = useState(false);
  const [consent, setConsent] = useState<ConsentRead>();
  const [thesisForms, setThesisForms] = useState<ThesisFormsRead>();
  const doc = useEditorState({ editor, selector: ({ editor }) => editor.state.doc, equalityFn: (a, b) => a === b });
  const model = useMemo(() => readRehearsal(doc, enabledChecks), [doc, enabledChecks]);
  // GR-174: the rules are read once, the rows follow the text.
  const [completeness, setCompleteness] = useState<CompletenessCheck>();
  useEffect(() => {
    let active = true;
    void import("./completeness").then((m) => m.loadCompleteness(assignmentId)).then((check) => { if (active) setCompleteness(() => check); }, () => undefined);
    return () => { active = false; };
  }, [assignmentId]);
  const completenessRows = useMemo(() => completeness?.(doc) ?? [], [completeness, doc]);
  // WEB-NUZ-PREDAJA-1 (PR-2): the declaration as the server holds it, the same read the steps of the
  // submission make; this browser's own mark no longer says "confirmed" while the server refuses.
  const { gate } = useDeclarationGate(assignmentId, declarationGate, { observeChanges: true });
  useEffect(() => {
    let active = true;
    const watch = watchSessionEnd(session ?? null, close);
    const current = () => active && !watch.ended();
    if (current()) {
      void loadRequirements(assignmentId).then((result) => { if (current()) setRequirements(result); });
      // A caller that already knows the approval passes it; otherwise the server is asked.
      if (documentId && approval === undefined) void loadMentorConsent(documentId).then((result) => { if (current()) setConsent(result); });
      if (documentId) void loadThesisForms(documentId).then((result) => { if (current()) setThesisForms(result); });
      if (documentId) void listComments(documentId, current).then((result) => {
        if (!current()) return;
        if (result.kind === "ok") setLoadedComments(result.threads); else setCommentsFailed(true);
      });
    }
    return () => { active = false; watch.close(); };
  }, [assignmentId, documentId, session, close, approval]);

  function leaveFor(action: () => void) {
    // The shared dialog must release focus before the editor or the next preview takes it.
    flushSync(close);
    action();
  }

  function select(from: number, to = from) {
    if (editor.isDestroyed || editor.state.doc !== doc) return;
    jumpInDocument(() => {
      editor.chain().setTextSelection({ from, to }).scrollIntoView().run();
      editor.view.focus();
    });
  }

  function jumpInDocument(action: () => void) {
    flushSync(() => { close(); onJumpToDocument?.(); });
    action();
  }

  const places = model.places.map((place) => ({ id: String(place.from), title: review.kind.hole, detail: place.context }));
  const advice = rowsOf(model.advice.slice(0, 8));
  const openComments = (comments ?? loadedComments)?.filter((thread) => thread.state !== "resolved"
    && thread.comments.some((comment) => comment.role === "teacher" && comment.body !== null));
  const commentRange = openComments && createAnchorPlacer((thread: CommentThread) => thread.anchor)(doc, openComments).find(Boolean);
  const { abstract, summary, keywords } = model;
  const rows = packageRows({
    approval: approval ?? "none", openPlaces: places.length, summaryWritten: Boolean(abstract?.text && summary?.text),
    declaration: gate.kind === "confirmed" || gate.kind === "not_required" ? "filled" : "missing",
  });
  const approvalDetail = approval !== undefined ? rows.find((row) => row.id === "approval")?.detail
    : documentId ? consentDetail(consent) : t.approvalUnavailable;
  const thesisFormsText = thesisFormsDetail(thesisForms);
  const form = messagesHr.beforeSubmit;
  const firstPlace = model.places[0];
  const placesNote = places.length ? t.missingPlaces.replace("{count}", String(places.length)) : null;
  // IDE-F3-WEB-PREDAJA-BLOK: too few or too many words, said first and with the way to the text; never a stop.
  const range = requirements?.kind === "ready" ? requirements.wordRange : null;
  const length = lengthNotice(model.words, range);
  const mendLength = length === null ? undefined : () => select(lengthPlaces(doc)[length.kind]);
  const missing = beforeSubmission(gate, places.length);
  const missingLine = gate.kind === "loading" ? t.declarationChecking
    : missing.count === 0 ? t.missingNothing : missing.items.map((item) => item.text).join(" ");

  function switchView(next: boolean) {
    flushSync(() => setShowPackage(next));
    (next ? packageIntro : packageButton).current?.focus();
  }

  // ED-OGL-6: the sample editor's sheet (#modal) with its .entry rows and #modal h3 headings; what is read stays the same.
  return <Dialog open sheet wide title={showPackage ? packageText.title : t.title} initialFocus={intro} onClose={close} closeLabel={t.close}>
    <div className={styles.sheet}>
    <OglScope />
    {showPackage ? <>
      <p ref={packageIntro} tabIndex={-1} className={oglStyles.note}><OglIcon name="Info" size={15} />{packageText.lead}</p>
      <ul className={styles.rows}>{rows.map((row) =>
        <Row key={row.id} title={packageText.rows[row.id]}
          mark={row.id === "approval" || (row.id === "work" && placesNote) ? "info" : row.detail ? "missing" : "ok"}>
          {row.id === "approval" ? approvalDetail
            : row.id === "work" && placesNote ? placesNote
            : row.detail || packageText.ok}
        </Row>)}</ul>
      <p className={oglStyles.note}><OglIcon name="Info" size={15} />{packageText.codeNever}</p>
    </> : <>
    <div ref={intro} tabIndex={-1} className={styles.top}><OglInfoBox title={t.missingTitle}>{missingLine}</OglInfoBox></div>
    {length !== null && <OglNote role="note" data-word-range={length.kind}><span><b>{length.title}.</b> {length.text}</span></OglNote>}
    <h3 className={oglStyles.group}>{t.placeWarnings} ({places.length})</h3>
    <Findings label={t.placeWarnings} items={places} empty={t.noPlaceWarnings} mark="info" onGo={(id) => {
      const place = model.places.find(({ from }) => String(from) === id);
      if (place) select(place.from, place.to);
    }} />

    <h3 className={oglStyles.group}>{t.parts}</h3>
    <ul className={styles.rows}>
      <Row title={t.scope} mark={length !== null ? "missing" : range !== null ? "ok" : "info"} open={mendLength}
        label={length === null ? undefined : `${length.kind === "low" ? t.lengthOpen : t.lengthOpenHigh}, ${t.scope}`}>
        <span role="status">{wordsLabel(model.words)}, {rangeDetail(model.words, requirements)}</span>
      </Row>
      <Row title={t.abstract} mark={abstract?.text ? "ok" : "missing"} open={abstract && (() => select(abstract.pos))}>
        {abstract?.text ? `${wordsLabel(countTextWords(abstract.text))}. ${t.abstractHint}` : t.unwritten}
      </Row>
      <Row title={t.summary} mark={summary?.text ? "ok" : "missing"} open={summary && (() => select(summary.pos))}>
        {summary?.text ? wordsLabel(countTextWords(summary.text)) : t.unwritten}
      </Row>
      <Row title={t.keywords} mark={keywords?.text ? "ok" : "missing"} open={keywords && (() => select(keywords.pos))}>
        {keywords?.text || t.unwritten}
      </Row>
      <Row title={t.declaration} mark={gate.kind === "loading" ? "info" : gate.kind === "confirmed" || gate.kind === "not_required" ? "ok" : "missing"}>{declarationText(gate)}</Row>
      <Row title={t.comments} mark={openComments === undefined ? "info" : openComments.length ? "missing" : "ok"} open={commentRange ? () => select(commentRange.from, commentRange.to)
        : onComments && (() => leaveFor(onComments))}>
        {openComments === undefined ? (commentsFailed || !documentId ? t.commentsUnavailable : t.approvalChecking) : t.unresolved.replace("{count}", String(openComments.length))}
      </Row>
      <Row title={t.places} mark={places.length ? "info" : "ok"} open={firstPlace && (() => select(firstPlace.from, firstPlace.to))}>
        {places.length ? t.placesCount.replace("{count}", String(places.length)) : t.noPlaces}
      </Row>
      <Row title={t.approval} mark={approvalDetail === t.approvalGiven ? "ok" : "info"}>{approvalDetail}</Row>
      {completenessRows.map((row) => <Row key={row.key} title={row.title} mark={row.mark}>{row.detail}</Row>)}
      {(["facultyRequirements", "uncited", "proofs", "forms"] as const).map((key) => {
        const supplement = supplements?.[key];
        const go = supplement?.open;
        return supplement && <Row key={key} title={t[key]} mark={supplement.mark} open={go && (() => leaveFor(go))}>
          {supplement.detail}
        </Row>;
      })}
      {thesisFormsText !== undefined && <Row title={t.thesisForms}>{thesisFormsText}</Row>}
      <Row title={form.form}>{form.formNotRun}</Row>
    </ul>

    {/* ED-POB-25: Lekta's findings stand here too, beside the open comments; the last check of this work is kept. */}
    {documentId && <Suspense fallback={null}><LektaCheck editor={editor} documentId={documentId} assignmentId={assignmentId}
      onJump={(pos) => select(pos + 1)} /></Suspense>}

    <h3 className={oglStyles.group}>{t.advisory} ({model.advice.length})</h3>
    <Findings label={t.advisory} items={advice} empty={t.noAdvice} mark="info" onGo={(id) => {
      const finding = model.advice.find((item) => item.id === id);
      if (finding && !editor.isDestroyed && editor.state.doc === doc) jumpInDocument(() => { jumpTo(editor, finding); });
    }} />
    {/* The sample closes the sheet with its note, above the footer. */}
    <p className={oglStyles.note}><OglIcon name="Info" size={15} />{t.intro}</p>
    </>}
    {/* The sample's `.foot`: quiet first, at most one gold primary last. `submit(true)`: primary("export", "Pregledaj izvoz", "FileDown"). */}
    <div className={oglStyles.foot}>
      <button type="button" className={oglStyles.quiet} onClick={close}>{t.close}</button>
      {showPackage
        ? <button type="button" className={oglStyles.soft} onClick={() => switchView(false)}>{t.backToRehearsal}</button>
        : <button ref={packageButton} type="button" className={oglStyles.soft} onClick={() => switchView(true)}>{packageText.title}</button>}
      {onPrintPreview && !showPackage ? <button type="button" className={oglStyles.primary} onClick={() => leaveFor(onPrintPreview)}><OglIcon name="FileDown" />{t.print}</button> : null}
    </div>
    </div>
  </Dialog>;
}
