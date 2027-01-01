"use client";

// PIL-K-KOMENTARI-EDITOR: the Comments card (WEB-2130) mounted in the student's editor over the
// real port (port.ts). The editor gives the selection, the size of the text and the jump to a
// place; anchors are made and placed against the text this editor holds (BACKEND 4.11). One card
// per session: under another session the card starts again from nothing (F-088), and once the
// session ends, here or in another tab, no thread or typed reply stays on screen (F-093). A
// submitted work is read only. Without an editor (the submitted view) no place is claimed.
import type { Node as PmNode } from "@tiptap/pm/model";
import type { EditorEvents } from "@tiptap/core";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { StudentPortfolio } from "../../student/portfolio/PortfolioReflections";
import { StudentAudio } from "../../studio-audio/StudentAudio";
import { evidencePosition } from "../../defence";
import { readStudentHistory } from "../../student/submission/history/contract";
import { createApi } from "@/client/api";
import { deviceOwner } from "@/client/device-forget";
import { watchSessionEnd, type SessionWatch } from "@/client/session-end";
import type { SessionMark } from "@/client/session-marks";
import { ANCHOR_QUOTE_MAX, createTextAnchor, isTextAnchorInput, type TextAnchor } from "../../../../../editor-core/src/document/collaboration/index.ts";
import { anchorRange } from "../../../../../editor-core/src/editor/comment-anchor.ts";
import { NODE_ID_ATTRIBUTE } from "../../../../../editor-core/src/editor/interop.ts";
import { canonicalizeJcs } from "../../../../../editor-core/src/document/forensics/jcs.ts";
import type { HostSectionContext } from "../../../../../../src/components/editor/EditorPageWork.tsx";
import { useLocalIsolatedEditIfAny } from "../../../../../../src/components/editor/LocalDocument.tsx";
import type { IsolatedEdit, IsolatedEditContext } from "../../../../../../src/components/editor/isolated-edit.ts";

import { SuggestionCard, acceptanceTransaction, editorSuggestionsHr, planAcceptance, type ActionOutcome, type Decision, type Suggestion } from "../../../../../../src/components/editor/suggestions/index.ts";

import { useSettledDoc } from "../../../../../../src/components/editor/use-editor-read.ts";
import { watchReviewUpdates } from "../../../../../../src/components/review-updates.ts";
import { directEditPort } from "../../shared/direct-edit-setting/port";
import { TEACHER_SUGGESTION_AUTO_APPLY, autoApply, holdRejected, type AutoApply } from "./auto-apply";
import { chapterNameAt, useChapterScope } from "./chapter-scope";
import { CommentsPanel } from "./CommentsPanel";
import styles from "./comments.module.css";
import { commentsHr as t } from "./messages.hr";
import { lastSubmissionAt, type Comment, type Place, type Selection } from "./model";
import { readMyChanges } from "./my-changes";
import { feedKey, type StudentFeed, type PanelSnapshot } from "./student-feed";
import { commentsPort } from "./port";
import { acceptProposal, rejectProposal, readProposals, type AcceptedProposal, type ProposalsRead } from "./suggestions-port";
import { SameElsewhere } from "./SameElsewhere";
import { WordComments } from "./WordComments";
import { expressionOf } from "./same-elsewhere";
import { ConsultQuestions } from "../right/ConsultQuestions";
import { keepFocusRef } from "../keep-focus";
import { expectedAcceptance, matchesAcceptance } from "./suggestion-acceptance";
import { browserSeenStorage, readSeen, writeSeen } from "./seen-store";

type Editor = NonNullable<HostSectionContext["editor"]>;

/**
 * EDI-R10 (N-08): the teacher's proposals as cards of the student's Comments card, with "Prihvati" and
 * "Odbij". Acceptance is the student's own change: the place is found in the text this editor holds
 * BEFORE the server is asked, and a place not found reliably asks nothing and changes nothing; only
 * when the server confirms is the text changed. A read-only view (submitted, no editor) offers no action.
 */
/**
 * Accepts or rejects one suggestion: the place is planned BEFORE the server is asked, and the text changes
 * only when the server confirms. `changed` runs when the list should be read again. Shared by the proposal
 * cards, by a suggestion carried on a comment (ED-D-PRIJEDLOG) and by the teacher's direct edits (ARH-E6),
 * which give `allow`: asked while the editor is held, right before the acceptance is sent; false sends nothing.
 * `sending` runs only when the acceptance is really sent, after the last check.
 */
export async function decideSuggestion(
  editorRef: { readonly current: Editor | null },
  s: Pick<Suggestion, "id" | "replacement"> & { readonly anchor: Suggestion["anchor"] | null; readonly reason?: string | undefined }, decision: Decision, submitted: boolean,
  current: () => boolean, changed: () => void, isolated: IsolatedEdit | null = null,
  allow: (() => Promise<boolean>) | null = null, sending: () => void = () => {},
): Promise<ActionOutcome> {
  if (decision === "withdraw" || submitted || !current()) return "forbidden";
  const editor = liveOf(editorRef);
  if (decision === "accept") {
    // Only acceptance needs the place: a suggestion whose place is lost can still be rejected.
    const { anchor, replacement } = s;
    if (!anchor) return "invalid";
    const plan = editor ? planAcceptance(editor.state.doc, { anchor, replacement }) : null;
    if (!editor || !plan) return "invalid";
    if (!isolated) return "unavailable";
    let accepted = false;
    let applied = false;
    const attempt: { current?: { doc: PmNode; boundary: string; expected: AcceptedProposal;
      response: ReturnType<typeof acceptProposal>; resume: IsolatedEditContext["resume"] } } = {};
    // Keep an edit followed by Undo distinct from an untouched document. The original
    // isolation's deadline still releases the editor and permanently cancels its context.
    let edited = false;
    const observe = ({ transaction, appendedTransactions }: EditorEvents["transaction"]) => {
      if (attempt.current && [transaction, ...appendedTransactions].some((tr) => tr.docChanged)) edited = true;
    };
    editor.on("transaction", observe);
    try {
      let result = await isolated.run<ActionOutcome>(async (context) => {
        if (!current()) return "signedOut";
        if (!context.current() || context.editor !== editorRef.current) return "conflict";
        const doc = context.editor.state.doc;
        const exactPlan = planAcceptance(doc, { anchor, replacement });
        if (!exactPlan) return "invalid";
        const tr = acceptanceTransaction(context.editor.state, exactPlan, s.id);
        const after = context.project(tr);
        if (!after) return "invalid";
        const expected = await expectedAcceptance(context.before.document, after, doc, exactPlan, { id: s.id, anchor, replacement });
        if (!current()) return "signedOut";
        if (!expected || !context.current()) return "conflict";
        const boundary = canonicalizeJcs(context.before);
        if (allow) {
          if (!(await allow())) return "unavailable";
          if (!current()) return "signedOut";
          if (!context.current() || context.editor !== editorRef.current || context.editor.state.doc !== doc) return "conflict";
        }
        sending();
        const response = acceptProposal(s.id);
        attempt.current = { doc, boundary, expected, response, resume: context.resume };
        const out = await response;
        if (out.kind !== "ok") return out.kind;
        accepted = true;
        if (!current()) return "signedOut";
        // The returned bytes and metadata must describe only the held transaction.
        // A late answer, a different base or any unrelated edit changes nothing.
        if (!context.current() || context.editor !== editorRef.current || context.editor.state.doc !== doc ||
            !matchesAcceptance(out.accepted, expected)) return "conflict";
        applied = context.apply(tr);
        return applied ? "ok" : "conflict";
      }, { publishBefore: true });
      let lateOutcome: ActionOutcome | null = null;
      const original = attempt.current;
      if (result.kind === "unavailable" && !result.applied && original) {
        // The server may have committed its one decision before the response was delayed.
        // Await that same response, never another POST or an inference from the list state.
        const answer = await original.response;
        if (answer.kind === "ok") accepted = true;
        if (!current()) lateOutcome = "signedOut";
        else if (answer.kind !== "ok") lateOutcome = answer.kind;
        else if (edited || editorRef.current !== editor || editor.isDestroyed || editor.state.doc !== original.doc ||
            !matchesAcceptance(answer.accepted, original.expected)) lateOutcome = "conflict";
        else result = await original.resume<ActionOutcome>(async (context) => {
          if (!current()) return "signedOut";
          if (!context.current() || edited || context.editor !== editor || editorRef.current !== editor ||
              context.editor.state.doc !== original.doc || canonicalizeJcs(context.before) !== original.boundary) return "conflict";
          const exactPlan = planAcceptance(context.editor.state.doc, { anchor, replacement });
          if (!exactPlan) return "invalid";
          const tr = acceptanceTransaction(context.editor.state, exactPlan, s.id);
          const after = context.project(tr);
          if (!after) return "invalid";
          const expected = await expectedAcceptance(context.before.document, after, context.editor.state.doc, exactPlan, { id: s.id, anchor, replacement });
          if (!current()) return "signedOut";
          if (!context.current() || edited || editorRef.current !== editor || !expected ||
              !matchesAcceptance(answer.accepted, expected)) return "conflict";
          applied = context.apply(tr);
          return applied ? "ok" : "conflict";
        }, () => current() && !edited && editorRef.current === editor && !editor.isDestroyed);
      }
      const out: ActionOutcome = lateOutcome ?? (result.kind === "confirmed" || result.kind === "unchanged" ? result.value
        : result.kind === "pending" ? "pending"
        : result.kind === "signedOut" ? "signedOut" : result.applied ? "pending" : result.kind);
      if (accepted || out === "conflict") changed();
      return out;
    } catch {
      if (accepted) changed();
      return applied ? "pending" : "unavailable";
    } finally { editor.off("transaction", observe); }
  }
  // Before the server is asked: a rejection that fails must not leave the suggestion to be applied by itself.
  if (editor) holdRejected(editor, s.id);
  const out = await rejectProposal(s.id, {}, s.reason);
  if (out === "ok" || out === "conflict") changed();
  return out;
}

/** The message a decision ends with, as the proposal card words it. */
export function decisionMessage(decision: "accept" | "reject", out: ActionOutcome): string {
  if (out === "ok") return decision === "accept" ? editorSuggestionsHr.toast.accepted : editorSuggestionsHr.toast.rejected;
  if (out === "pending") return editorSuggestionsHr.toast.pending;
  return out === "invalid" && decision === "accept" ? editorSuggestionsHr.notPlaced : editorSuggestionsHr.errors[out];
}

const directEdit = directEditPort();
/** How often the open, visible work reads the teacher's proposals again while they are applied by themselves. */
const PROPOSALS_REFRESH_MS = 15_000;

/** The teacher's proposals of one work. Without `autoApplies` they are read when the card opens and after a decision, and nothing else runs. */
function Proposals({ autoApplies, editor, editorRef, documentId, submitted, current, sessionOn, deciding, linked, onListed, isolated }: {
  autoApplies: boolean;
  editor: Editor | null; editorRef: { readonly current: Editor | null }; documentId: string; submitted: boolean; current: () => boolean;
  /** Like `current`, but it still answers once the card is closed: a decision the server took is carried out. */
  sessionOn: () => boolean;
  /** Decisions the student is making by hand; a direct edit waits for them. */
  deciding: { current: number };
  isolated: IsolatedEdit | null;
  /** Suggestions already shown with their comment (ED-D-PRIJEDLOG): not repeated here. */
  linked: ReadonlySet<string>;
  /** Every list read, so a comment's own card can show the reason of its rejected suggestion (E27). */
  onListed: (suggestions: readonly Suggestion[], offersReason: boolean) => void;
}) {
  const [read, setRead] = useState<ProposalsRead>({ kind: "unavailable" });
  const [loaded, setLoaded] = useState(false);
  const [applied, setApplied] = useState<"ok" | "pending" | null>(null);
  const [lost, setLost] = useState<readonly Suggestion[]>([]);
  const auto = useRef<AutoApply | null>(null);
  const updates = useRef<{ refresh: () => Promise<void> } | null>(null);
  const load = useCallback(() => { void updates.current?.refresh(); }, []);
  const automatic = autoApplies && editor !== null && !submitted;

  // ARH-E6 (D-34): with the student's permission this editor applies the teacher's edits by itself (auto-apply.ts).
  useEffect(() => {
    if (!autoApplies || !editor || submitted || !isolated) return;
    let mounted = true;
    const engine = autoApply({
      editor,
      open: () => mounted && current() && editorRef.current === editor,
      deciding: () => deciding.current > 0,
      readMode: () => directEdit.read(documentId),
      accept: (s, allow, sending) => decideSuggestion(editorRef, s, "accept", false, sessionOn, () => {}, isolated, allow, sending),
      refresh: load,
      onApplied: (outcome) => { if (mounted) setApplied(outcome); },
    });
    auto.current = engine;
    return () => { mounted = false; engine.stop(); auto.current = null; };
  }, [autoApplies, editor, submitted, isolated, documentId, current, sessionOn, deciding, editorRef, load]);

  useEffect(() => {
    const subscription = watchReviewUpdates<ProposalsRead>({
      automatic, intervalMs: PROPOSALS_REFRESH_MS, current,
      read: () => readProposals(documentId),
      receive: (result) => {
        setLoaded(true);
        // While the list is read again by itself, a list once read stays on screen when a later read fails; a refusal or a lost sign-in replaces it.
        setRead((prior) => ((automatic && prior.kind === "ok" && result.kind === "unavailable") || JSON.stringify(prior) === JSON.stringify(result) ? prior : result));
        if (result.kind === "ok") {
          onListed(result.suggestions, result.offersReason);
          setLost(auto.current?.listed(result.suggestions) ?? []);
        }
      },
    });
    updates.current = subscription;
    return () => { subscription.stop(); updates.current = null; };
  }, [documentId, current, automatic, onListed]);

  const decide = async (s: Suggestion, decision: Decision, reason?: string) => {
    deciding.current += 1;
    try { return await decideSuggestion(editorRef, { ...s, reason }, decision, submitted, current, load, isolated); } finally { deciding.current -= 1; }
  };

  if (!loaded) return <p role="status" className={styles.muted}>{t.proposalsLoading}</p>;
  if (read.kind === "signedOut") return null;
  if (read.kind !== "ok") return <p role="status" className={styles.muted}>{t.proposalsUnavailable}</p>;
  // Only a proposal still open or already decided is a card; nothing to show is no section at all.
  const own = read.suggestions.filter((s) => !linked.has(s.id));
  return (
    <>
      {autoApplies && <div role="status" className={styles.muted}>
        {applied && <p>{applied === "ok" ? t.directApplied : editorSuggestionsHr.toast.pending}</p>}
        {lost.map((s) => <p key={s.id}>{t.directNotApplied(s.anchor.quote)}</p>)}
      </div>}
      {own.length > 0 && <section ref={keepFocusRef} aria-label={editorSuggestionsHr.title}>
        <h3>{editorSuggestionsHr.title}</h3>
        <p className={styles.muted}>{editorSuggestionsHr.note}</p>
        {submitted && <p className={styles.muted}>{t.proposalsReadOnly}</p>}
        {own.map((s) => (
          <SuggestionCard key={s.id} suggestion={s} viewer="student" readOnly={submitted} offersReason={read.offersReason} onDecide={(d, why) => decide(s, d, why)} />
        ))}
      </section>}
    </>
  );
}

/** The anchor for a place inside one paragraph of `doc`, or null (another paragraph, blank, too long). */
export function anchorAt(doc: PmNode, place: Place): TextAnchor | null {
  if (place.from < 0 || place.to > doc.content.size || place.to <= place.from) return null;
  const $from = doc.resolve(place.from);
  const $to = doc.resolve(place.to);
  const block = $from.parent;
  const nodeId = block.attrs[NODE_ID_ATTRIBUTE];
  if (!$from.sameParent($to) || !block.isTextblock || typeof nodeId !== "string") return null;
  const nodeText = block.textContent;
  let start = block.textBetween(0, $from.parentOffset).length;
  let end = start + block.textBetween($from.parentOffset, $to.parentOffset).length;
  while (start < end && /\s/u.test(nodeText[start]!)) start += 1;
  while (end > start && /\s/u.test(nodeText[end - 1]!)) end -= 1;
  if (start === end || [...nodeText.slice(start, end)].length > ANCHOR_QUOTE_MAX) return null;
  const anchor = createTextAnchor({ nodeId: nodeId as TextAnchor["nodeId"], nodeText, start, end });
  return isTextAnchorInput(anchor) ? anchor : null;
}

const liveOf = (ref: { readonly current: Editor | null }): Editor | null => (ref.current && !ref.current.isDestroyed ? ref.current : null);

export function CommentsHost(props: {
  /** Given only by tests; the application uses TEACHER_SUGGESTION_AUTO_APPLY. */
  autoApplies?: boolean;
  feed?: StudentFeed; replayHref?: string; editor: Editor | null; documentId: string; session: SessionMark | null; submitted: boolean; signedOut?: boolean;
  /** The key of the student's notes on this device (the assignment, as in the left panel); without it the document's id. */
  notesId?: string;
}) {
  return <SessionComments key={feedKey(props.documentId, props.session)} {...props} />;
}

function SessionComments({ autoApplies = TEACHER_SUGGESTION_AUTO_APPLY, feed, replayHref, editor, documentId, session, submitted, signedOut = false, notesId }: {
  autoApplies?: boolean;
  feed?: StudentFeed; replayHref?: string;
  editor: Editor | null; documentId: string; session: SessionMark | null; submitted: boolean; signedOut?: boolean; notesId?: string;
}) {
  const isolated = useLocalIsolatedEditIfAny();
  const [ended, setEnded] = useState(false);
  const watchRef = useRef<SessionWatch | null>(null);
  // Kept after the card closes: its record of the session still tells whether the session ended.
  const lastWatch = useRef<SessionWatch | null>(null);
  const tag = session?.tag ?? null;
  const at = session?.at ?? 0;
  useLayoutEffect(() => {
    const watch = watchSessionEnd(tag === null ? null : { tag, at }, () => setEnded(true));
    watchRef.current = watch;
    lastWatch.current = watch;
    return () => { watch.close(); if (watchRef.current === watch) watchRef.current = null; };
  }, [tag, at]);
  const stopped = ended || signedOut;
  const stoppedRef = useRef(stopped);
  stoppedRef.current = stopped;
  const current = useCallback(() => !stoppedRef.current && watchRef.current !== null && !watchRef.current.ended(), []);
  const sessionOn = useCallback(() => !stoppedRef.current && lastWatch.current !== null && !lastWatch.current.ended(), []);
  const deciding = useRef(0);

  const editorRef = useRef(editor);
  editorRef.current = editor;
  const live = () => liveOf(editorRef);
  const port = useMemo(() => commentsPort({
    current,
    withRounds: true,
    locate: (anchor) => { const e = live(); return e ? anchorRange(e.state.doc, anchor) : null; },
    anchorFor: (place) => { const e = live(); return e ? anchorAt(e.state.doc, place) : null; },
  }), [current]);

  const key = feedKey(documentId, session);
  const replyMemory = useMemo(() => feed && !submitted && !stopped ? {
    read: () => feed.readReplies(key),
    save: (values: ReturnType<StudentFeed["readReplies"]>) => feed.keepReplies(key, values),
  } : undefined, [feed, key, stopped, submitted]);
  useLayoutEffect(() => {
    if (submitted || stopped) feed?.clearReplies();
  }, [feed, submitted, stopped]);
  const publish = useCallback((load: PanelSnapshot["load"], refresh: () => void) => {
    feed?.publish({ key, load, refresh, anchorOf: port.anchorOf, onSessionEnd: () => setEnded(true) });
  }, [feed, key, port]);
  useLayoutEffect(() => {
    if (!feed) return;
    if (stopped) publish({ kind: "signedOut" }, () => {});
    return () => feed.publish(null);
  }, [feed, publish, stopped]);

  // Read again once typing pauses: every comment is placed against the whole work (Daniel 7. 12.: letters lagged).
  const doc = useSettledDoc(editor);
  const projectPlace = useMemo(() => {
    const locate = (anchor: TextAnchor) => doc ? anchorRange(doc, anchor) : null;
    return (place: Place) => port.projectPlace(place, locate);
  }, [doc, port]);

  const matchesSelection = useCallback((place: Place) => {
    const current = liveOf(editorRef)?.state.doc;
    return !!current && place.from >= 0 && place.to <= current.content.size &&
      current.textBetween(place.from, place.to, " ") === place.quote;
  }, []);
  const selection = useCallback((): Selection | null => {
    const e = liveOf(editorRef);
    if (!e || submitted) return null;
    const { from, to, $from, $to } = e.state.selection;
    const selectionDoc = e.state.doc;
    return { from, to, quote: selectionDoc.textBetween(from, to, " "), at: Date.now(), sameParagraph: $from.sameParent($to) && $from.parent.isTextblock,
      evidencePosition: () => evidencePosition(selectionDoc, from, to) };
  }, [submitted]);
  // Recheck both passages in the live editor before attaching or sending a quote.
  const examplePosition = useCallback((selected: Place, source: Place) => {
    const doc = liveOf(editorRef)?.state.doc;
    const anchor = port.anchorOf(source);
    if (!doc || submitted || !anchor || selected.from < 0 || selected.to > doc.content.size ||
      doc.textBetween(selected.from, selected.to, " ") !== selected.quote) return null;
    const range = anchorRange(doc, anchor);
    if (!range || doc.resolve(range.from).sameParent(doc.resolve(selected.from))) return null;
    return evidencePosition(doc, selected.from, selected.to);
  }, [port, submitted]);
  const docSize = useCallback(() => liveOf(editorRef)?.state.doc.content.size ?? 0, []);
  const paragraphOf = useCallback((place: Place): string | null => {
    if (!doc || submitted || place.lost || place.from < 0 || place.from >= place.to || place.to > doc.content.size) return null;
    const anchor = port.anchorOf(place);
    const start = doc.resolve(place.from);
    return anchor && start.sameParent(doc.resolve(place.to)) && start.parent.type.name === "paragraph"
      && start.parent.attrs[NODE_ID_ATTRIBUTE] === anchor.nodeId ? anchor.nodeId : null;
  }, [doc, port, submitted]);
  const onJump = useCallback((place: Place) => {
    const e = liveOf(editorRef);
    if (!e) return;
    // Placed again against the text as it is now: an edit since the list was read moves the place.
    const anchor = port.anchorOf(place);
    const range = anchor ? anchorRange(e.state.doc, anchor) : null;
    if (!range) return;
    e.chain().setTextSelection(range).scrollIntoView().run();
    e.view.focus();
  }, [port]);
  // The list projects each place against this same document snapshot.
  const currentText = useCallback((range: Place): string | null =>
    doc && !range.lost ? doc.textBetween(range.from, range.to, " ") : null, [doc]);
  // STUD-4: the heading a comment's place lies under, for the Mentor card's head.
  const chapterOf = useCallback((range: Place): string | null => (doc ? chapterNameAt(doc, range.from) : null), [doc]);
  const onSessionEnd = useCallback(() => setEnded(true), []);
  // ED-97: the chapter under the cursor, for "Ovo poglavlje"; without an editor the card has no scope.
  const chapter = useChapterScope(editor);

  // ED-42 („Novo”): the last visit is kept in this browser only. It is read once when the card opens,
  // so what was new stays marked while the card is open, and recorded each time the card has read its
  // list, never at the end of the page. Without a record (first visit, storage off) nothing is claimed new.
  const [seen] = useState(() => readSeen(browserSeenStorage(), documentId));
  const [owner] = useState(() => deviceOwner());
  const onSeen = useCallback(() => {
    if (deviceOwner() === owner) writeSeen(browserSeenStorage(), documentId, Date.now());
  }, [documentId, owner]);

  // WorkEditorPage passes the assignment ID as notesId. A document ID is never an assignment fallback.
  const readSubmissionAt = useCallback(async () => {
    if (!notesId || !current()) return null;
    const result = await readStudentHistory(createApi(), notesId);
    if (!current()) return null;
    if (result.kind === "session-expired") setEnded(true);
    return result.kind === "ready" ? lastSubmissionAt(result.history.events, documentId) : null;
  }, [notesId, current, documentId]);

  // ED-D-PRIJEDLOG: a suggestion carried on a comment is decided on its card, through the same steps as a proposal.
  const [linked, setLinked] = useState<ReadonlySet<string>>(() => new Set());
  // Uredjivac-paneli: the expression an accepted suggestion replaced, while it still stands somewhere else.
  const [same, setSame] = useState<string | null>(null);
  const onLinked = useCallback((ids: ReadonlySet<string>) => {
    setLinked((was) => (was.size === ids.size && [...ids].every((id) => was.has(id)) ? was : ids));
  }, []);
  // E27: the comments carry no reason, so it is taken from the list of suggestions, and from a rejection made here.
  const [reasons, setReasons] = useState<ReadonlyMap<string, string>>(() => new Map());
  const [offersReason, setOffersReason] = useState(false);
  const onListed = useCallback((list: readonly Suggestion[], offers: boolean) => {
    setOffersReason(offers);
    setReasons((was) => {
      const added = list.filter((s) => s.rejectReason !== undefined && was.get(s.id) !== s.rejectReason);
      return added.length === 0 ? was : new Map([...was, ...added.map((s) => [s.id, s.rejectReason!] as const)]);
    });
  }, []);
  const rejectReasonOf = useCallback((id: string) => reasons.get(id), [reasons]);
  const onSuggestion = useCallback(async (c: Comment, decision: "accept" | "reject", reason?: string): Promise<string> => {
    if (!c.suggestion) return decisionMessage(decision, "conflict");
    // Without a place an acceptance asks nothing (decideSuggestion); a rejection still goes to the server.
    const anchor = port.anchorOf(c.place);
    const quote = c.place.quote;
    deciding.current += 1;
    let out: ActionOutcome;
    try {
      out = await decideSuggestion(editorRef, { id: c.suggestion.id, anchor, replacement: c.suggestion.text, reason }, decision, submitted, current, () => {}, isolated);
    } finally { deciding.current -= 1; }
    if (out === "signedOut") setEnded(true);
    if (decision === "accept" && (out === "ok" || out === "pending")) setSame(expressionOf(quote, c.suggestion.text));
    const id = c.suggestion.id;
    if (out === "ok" && reason !== undefined) setReasons((was) => new Map(was).set(id, reason));
    return out === "invalid" && reason !== undefined ? editorSuggestionsHr.reasonRefused : decisionMessage(decision, out);
  }, [port, submitted, current, isolated]);

  if (stopped) return <p role="status" className={styles.muted}>{t.signedOut}</p>;
  return (
    <>
      {submitted && <p className={styles.muted}>{t.submittedNote}</p>}
      {editor && !submitted && same !== null && <SameElsewhere key={same} editor={editor} text={same} onClose={() => setSame(null)} />}
      <CommentsPanel key={JSON.stringify([submitted, notesId])} replyMemory={replyMemory} onLoad={feed ? publish : undefined} replayHref={editor?.isEditable && !submitted ? replayHref : undefined} paragraphOf={paragraphOf} workId={documentId} role="student" submitted={submitted} port={port} matchesSelection={matchesSelection} selection={selection} examplePosition={examplePosition} docSize={docSize} currentText={currentText} chapterOf={chapterOf}
        seen={seen} readSubmissionAt={readSubmissionAt} onJump={onJump} onSessionEnd={onSessionEnd} onSeen={onSeen} changes={readMyChanges} projectPlace={projectPlace}
        anchorView={() => liveOf(editorRef)?.view ?? null}
        chapter={editor ? chapter : undefined} onSuggestion={editor ? onSuggestion : undefined} onLinked={onLinked} rejectReasonOf={rejectReasonOf} offersReason={offersReason} />
      <div data-mentor-rows="">
        <StudentAudio documentId={documentId} current={current} onSessionEnd={onSessionEnd} />
        <StudentPortfolio replayHref={editor?.isEditable && !submitted ? replayHref : undefined} documentId={documentId} current={current} onSessionEnd={onSessionEnd} selection={selection} />
      </div>
      {editor && !submitted && <WordComments editor={editor} documentId={documentId} />}
      {editor && !submitted && <ConsultQuestions workId={notesId ?? documentId} />}
      <Proposals autoApplies={autoApplies} editor={editor} editorRef={editorRef} documentId={documentId} submitted={submitted} current={current} sessionOn={sessionOn} deciding={deciding} linked={linked} onListed={onListed} isolated={isolated} />
    </>
  );
}
