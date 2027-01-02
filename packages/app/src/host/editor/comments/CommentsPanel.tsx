"use client";

// WEB-2130 (prototype comments2): the Comments card. Kinds, whose move it is and filters, closing
// in two steps, quick replies, one comment on several places, a new comment on selected text and
// saved comments. A write shows success only from the server's answer (B-6); a failed write keeps
// what was typed. The collaborator only reads and comments (INVENTAR §7 t. 5).
import { Button, Dialog, PillTag } from "@ductura/ui";
import { Fragment, useLayoutEffect, useEffect, useMemo, useRef, useState } from "react";

import { watchReviewUpdates } from "@/components/review-updates";
import { RejectReason, editorSuggestionsHr, reasonToSend } from "../../../../../../src/components/editor/suggestions/index.ts";
import { evidenceOnly, firstQuestion, withEvidence } from "../../defence";
import { useReportOpenComments } from "@/components/editor/layout-prefs/panel-counts";
import { listsStartWholeWork } from "@/components/editor/layout-prefs/preferences";

import { commentReturn } from "../../shared/replay-entry/entry";
import { CommentReplay } from "./CommentReplay";
import { stepTarget } from "./step-target";
import { ASK_COMMENT_EVENT, askedComment, takeAskedComment } from "./ask-comment";
import { COMMENT_STEP_EVENT, stepOf, takeCommentStep } from "./comment-step";
import { keepFocusRef } from "../keep-focus";
import { ALL_COMMENTS, readCommentView, writeCommentView } from "./view-memory";
import { COMMENT_MORE_EVENT, takeCommentMore } from "./comment-more";
import { MoreWindow } from "./MoreWindow";
import { OglEmpty, OglInfoBox, OglNote, OglScope, oglStyles as o } from "@/components/editor/ogl-dialog/parts";
import { COMMENT_FOCUS_EVENT, cardPosition, commentAt, takeCommentFocus } from "./comment-card";
import { StudentPanelIcon } from "../right/StudentPanelIcon";
import { ThreadCard } from "../right/thread/ThreadCard";
import styles from "./comments.module.css";
import { cssZoomOf } from "@ductura/ui";
import { commentTop, type AnchorView } from "../marks/comment-anchors";
import { MyChanges, type ReadMyChanges } from "./my-changes";
import { commentsHr as t } from "./messages.hr";
import { StudentPlan } from "./StudentPlan";
import { CommentsWalk, type WalkState } from "./walk";
import { StudentResponse, hintRequest, initialResponse, studentBody, studentTopic, type ExamplePosition, type ResponseDraft } from "./StudentResponse";
import {
  KINDS, abilities, applyFilters, bodyText, byRound, commentExcerpt, countsFor, groupWalkList, isMine, isNew, messageFor, openForPrint, printText, quickReply,
  repeated, safely, showFilters, statusOf, turnLabel, turnOf, usableSelection, walkList, withComment,
  type Comment, type CommentsPort, type Kind, type Place, type Read, type Role, type Selection, type TurnFilter,
} from "./model";

export { requestCommentStep } from "./comment-step";

type Load = { kind: "loading" } | Read;
type Dlg = "more" | "rounds" | "print" | "templates" | "new" | "changes" | null;

/**
 * "Prije i poslije" of a comment: the text it was written on and the text in that place now, shown only when
 * they differ. `now` is null when the place cannot be read; an empty place means the text was deleted.
 */
export function BeforeAfter({ quote, now }: { quote: string; now: string | null }) {
  if (now === null || now === quote) return null;
  return (
    <details>
      <summary className={styles.muted}>{t.beforeAfter}</summary>
      <p className={styles.sub}>{t.whenWritten}</p>
      <p className={styles.quote}>„{quote}”</p>
      <p className={styles.sub}>{t.nowText}</p>
      {now === "" ? <p className={styles.muted}><i>{t.alsoGone}</i></p> : <p className={styles.quote}>„{now}”</p>}
    </details>
  );
}

/** ED-97: the chapter the cursor is in (level 2 heading up to the next one); null outside every chapter. */
export type ChapterScope = { readonly title: string; readonly from: number; readonly to: number } | null;

export function CommentsPanel({ replyMemory, onLoad, replayHref, paragraphOf, workId, role, submitted = false, port, selection, matchesSelection, examplePosition, docSize, currentText, activeId, seen = 0, readSubmissionAt, onJump, onSessionEnd, onSeen, now = Date.now, changes, chapter, chapterOf, projectPlace, anchorView, onSuggestion, onLinked, rejectReasonOf, offersReason = false }: {
  /** STUD-4: the heading a comment's place lies under (the Mentor card's head shows it, muted); absent, the card shows none. */
  chapterOf?: (place: Place) => string | null;
  /** D38: the editor view, to find each comment's line; absent, "Uz tekst" is off. */
  anchorView?: () => AnchorView | null;
  replyMemory?: { read: () => Record<string, ResponseDraft>; save: (values: Record<string, ResponseDraft>) => void };
  onLoad?: (load: Load, refresh: () => void) => void;
  workId: string; role: Role; submitted?: boolean; port: CommentsPort | null;
  /** The text at a comment's place in the document as it is now; null when it cannot be read. */
  currentText?: (place: Place) => string | null;
  /** Reproject a stored anchor onto the document currently shown in the editor. */
  projectPlace?: (place: Place) => Place;
  replayHref?: string;
  paragraphOf?: (place: Place) => string | null;
  /** The last selection in the text, kept by the editor (buttons here must not lose it). */
  examplePosition?: (selected: Place, source: Place) => ExamplePosition | null;
  matchesSelection?: (place: Place) => boolean;
  selection: () => Selection | null; docSize: () => number; activeId?: string | null; seen?: number;
  readSubmissionAt?: () => Promise<number | null>;
  onJump: (place: Place) => void; onSessionEnd?: () => void; onSeen?: () => void; now?: () => number;
  /** ED-42: the student's own changes since the last review; absent, the menu has no such item. */
  changes?: ReadMyChanges;
  /** ED-97: absent, the card has no "Ovo poglavlje / Cijeli rad" scope (a view without the text). */
  chapter?: ChapterScope;
  /** ED-D-PRIJEDLOG: decides a comment's suggestion and answers the message to show; absent, the card offers no decision. */
  onSuggestion?: (c: Comment, decision: "accept" | "reject", reason?: string) => Promise<string>;
  /** E27: the reason the student gave when rejecting that suggestion, when known. */
  rejectReasonOf?: (suggestionId: string) => string | undefined;
  /** The server takes a reason with a rejection (E27). */
  offersReason?: boolean;
  /** ED-D-PRIJEDLOG: the suggestion ids the comments carry, so the host does not show them twice. */
  onLinked?: (ids: ReadonlySet<string>) => void;
}) {
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  // IDE-R5: count threads once across the whole work, including general comments.
  // Repositioning anchors or narrowing the visible list cannot change this total.
  const threads = load.kind === "ready" ? load.comments : null;
  const requiredOpen = useMemo(() => {
    if (!threads?.some((c) => c.kind !== null)) return null;
    return threads.filter((c) => c.kind === "must" && !c.resolved).length;
  }, [threads]);
  const comments = useMemo(() => {
    if (load.kind !== "ready") return [];
    if (!projectPlace) return load.comments;
    return load.comments.map((comment) => {
      const place = projectPlace(comment.place);
      return place === comment.place ? comment : { ...comment, place };
    });
  }, [load, projectPlace]);
  // ED-116: "Popisi prvo pokazuju" in the right panel's settings chooses where the list opens.
  const [wholeWork, setWholeWork] = useState(listsStartWholeWork);
  // ED-POB-57: the chosen view comes back the next time the same work is opened.
  const [{ turn, kind: kindFilter }, setView] = useState(() => readCommentView(workId));
  const setTurn = (next: TurnFilter) => setView((view) => ({ ...view, turn: next }));
  const setKindFilter = (next: Kind | null) => setView((view) => ({ ...view, kind: next }));
  useEffect(() => writeCommentView(workId, { turn, kind: kindFilter }), [workId, turn, kindFilter]);
  // SessionComments remounts on a document or session change. Every thread keeps
  // separate unsent replies for ordinary writing, clarification and disagreement.
  // OC-40: `resolve` marks a reply asked for by a refused "Označi kao riješeno"; once sent, the comment is resolved.
  const [reply, setReply] = useState<{ id: string; mode?: "clarify" | "disagree"; resolve?: true } | null>(null);
  const replyFor = reply?.id ?? null;
  const newText = useRef<HTMLTextAreaElement>(null);
  const replyEditor = useRef<HTMLDivElement>(null);
  const [failedReply, setFailedReply] = useState<{ target: typeof reply; unknown: boolean } | null>(null);
  const [responses, setResponses] = useState<Record<string, ResponseDraft>>(() => replyMemory?.read() ?? {});
  useLayoutEffect(() => { replyMemory?.save(responses); }, [replyMemory, responses]);
  const responseKey = (id: string, mode: string = reply?.mode ?? "reply") => JSON.stringify([id, mode]);
  const hasDraft = (id: string, mode: string) => {
    const value = responses[responseKey(id, mode)];
    return value && (value.text.trim() !== "" || value.level !== "" || !!value.example);
  };
  const responseFor = (id: string) => responses[responseKey(id)] ?? initialResponse(reply?.mode ? quickReply(reply.mode) : "");
  const draft = reply ? responseFor(reply.id).text : "";
  const setDraft = (text: string) => {
    if (reply) setResponses((current) => ({ ...current, [responseKey(reply.id)]: initialResponse(text) }));
  };
  const [backFor, setBackFor] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [dlg, setDlg] = useState<Dlg>(null);
  // Load history only on opening the filters. Keep a proven date for this document session.
  const [submittedAt, setSubmittedAt] = useState<number | null>(null);
  useEffect(() => {
    if (dlg !== "more" || !readSubmissionAt || submittedAt !== null || !comments.length) return;
    let active = true;
    void readSubmissionAt().then((date) => { if (active) setSubmittedAt(date); });
    return () => { active = false; };
  }, [dlg, readSubmissionAt, submittedAt, comments.length]);
  const [form, setForm] = useState<{ text: string; kind: Kind; save: boolean; place: Place | null; sel: Place | null }>({ text: "", kind: "must", save: false, place: null, sel: null });
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setWriting] = useState(false);
  const [rejectWhy, setRejectWhy] = useState<Readonly<Record<string, string>>>({});
  const writing = useRef(false);
  const generation = useRef(0);
  const setBusy = (value: boolean) => {
    // A list requested before the write cannot replace the server-confirmed reply.
    if (value) generation.current++;
    writing.current = value;
    setWriting(value);
  };
  // WEB-F4-EDI-R20: "Prethodni / Sljedeći" walks the comments now shown, in their order.
  const [cursor, setCursor] = useState<string | null>(null);
  // ED-CIJELI D38 ("Uz tekst"): each card is pushed down to the line of its mark in the text.
  const [alongside, setAlongside] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const list = listRef.current;
    const cards = list ? [...list.querySelectorAll<HTMLElement>("[data-cid]")] : [];
    const view = alongside ? anchorView?.() ?? null : null;
    for (const card of cards) card.style.marginTop = "";
    if (!list || !view) return;
    const align = () => {
      for (const card of cards) card.style.marginTop = "";
      for (const card of cards) {
        const id = card.getAttribute("data-cid");
        const markTop = id === null ? null : commentTop(view, comments, id);
        if (markTop === null) continue;
        // Screen px to the card's CSS px (ED-TECNA-LJESTVICA: the editor is zoomed above 1440 px).
        const gap = (markTop - card.getBoundingClientRect().top) / cssZoomOf(card);
        if (gap > 0) card.style.marginTop = `${Math.round(gap)}px`;
      }
    };
    align();
    const again = () => { align(); };
    document.addEventListener("scroll", again, true);
    return () => {
      document.removeEventListener("scroll", again, true);
      for (const card of cards) card.style.marginTop = "";
    };
  });
  // ED-78: "Riješi redom", the open comments one at a time; null while the card shows its list.
  /** The comment whose place the student was taken to; its next step is "Označi kao riješeno". */
  const [visited, setVisited] = useState<string | null>(null);
  /** The card opened here, until its state changes or the cursor comes to another comment in the text. */
  const [chosen, setChosen] = useState<{ id: string; resolved: boolean } | null>(null);
  useEffect(() => setChosen(null), [activeId]);
  // The sheet's foot stands over the end of the card on a phone, so "Pošalji odgovor" is brought above it.
  useEffect(() => {
    const send = replyFor === null ? null : listRef.current?.querySelector("[data-reply-actions]");
    if (send && typeof send.scrollIntoView === "function") send.scrollIntoView({ block: "nearest" });
  }, [replyFor]);
  // The opened card moves to the top of the list; the focus goes with it. A step from the foot leaves the focus on its arrow.
  const focusCard = useRef(false);
  useEffect(() => {
    const card = chosen ? [...listRef.current?.querySelectorAll<HTMLElement>("[data-cid]") ?? []].find((el) => el.dataset.cid === chosen.id) : undefined;
    if (focusCard.current) card?.focus();
    // By now the card stands at its new place in the list.
    else if (typeof card?.scrollIntoView === "function") card.scrollIntoView({ block: "nearest" });
    focusCard.current = false;
  }, [chosen]);
  const [walk, setWalk] = useState<WalkState | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const [stale, setStale] = useState(false);
  const updates = useRef<ReturnType<typeof watchReviewUpdates> | null>(null);
  const read = () => updates.current?.refresh();
  useLayoutEffect(() => onLoad?.(load, () => { void updates.current?.refresh(); }), [onLoad, load]);
  useEffect(() => {
    setLoad({ kind: "loading" });
    if (!port) { setLoad({ kind: "unavailable" }); return; }
    let started = 0;
    const subscription = watchReviewUpdates({
      automatic: role === "student",
      current: () => alive.current,
      read: async () => {
        started = generation.current;
        return writing.current ? { kind: "writing" as const } : port.read(workId);
      },
      receive: (result) => {
        if (result.kind === "signedOut") onSessionEnd?.();
        else if (result.kind !== "forbidden" && (started !== generation.current || result.kind === "writing")) return;
        setStale(result.kind === "unavailable");
        setLoad((prior) => prior.kind === "ready" && result.kind === "unavailable" ? prior : result);
      },
    });
    updates.current = subscription;
    return () => { subscription.stop(); updates.current = null; };
  }, [port, workId, role, onSessionEnd]);
  useEffect(() => {
    if (load.kind !== "ready" || !onLinked) return;
    onLinked(new Set(load.comments.flatMap((c) => (c.suggestion ? [c.suggestion.id] : []))));
  }, [load, onLinked]);
  // ED-48: "Pitaj mentora" from the chapter sheet opens a new comment on the chapter's title,
  // its first line written; the card takes it once the list is read.
  const [asked, setAsked] = useState<string | null>(null);
  useEffect(() => {
    if (submitted) return;
    const early = takeAskedComment();
    if (early !== null) setAsked(early);
    const onAsk = (event: Event) => { if (askedComment(event) === null) return; const text = takeAskedComment(); if (text !== null) setAsked(text); };
    document.addEventListener(ASK_COMMENT_EVENT, onAsk);
    return () => document.removeEventListener(ASK_COMMENT_EVENT, onAsk);
  }, [submitted]);
  useEffect(() => {
    if (asked === null || load.kind !== "ready") return;
    setAsked(null);
    const place = usableSelection(selection(), now(), docSize());
    if (!place) { setMessage(t.needSelection); return; }
    setForm({ text: asked, kind: "must", save: false, place, sel: place });
    setDlg("new");
  }, [asked, load.kind, selection, now, docSize]);
  // ED-119 (prototype app.js `.cmt` click): a click on a comment in the text brings it into focus here,
  // past the filters and the chapter scope, and scrolls its card into view.
  const [focusAt, setFocusAt] = useState<number | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const returned = useRef(false);
  useEffect(() => {
    if (returned.current || !replayHref || !paragraphOf || submitted || stale || load.kind !== "ready") return;
    const note = commentReturn(window.location.search);
    if (!note) return;
    const hit = comments.find((c) => c.id === note.thread && !c.general && paragraphOf(c.place) === note.paragraph);
    if (!hit) return;
    returned.current = true;
    setPinned(hit.id);
    setCursor(hit.id);
  }, [comments, load.kind, paragraphOf, replayHref, stale, submitted]);
  useEffect(() => {
    const early = takeCommentFocus();
    if (early !== null) setFocusAt(early);
    const onFocus = (event: Event) => { if (cardPosition(event) === null) return; const pos = takeCommentFocus(); if (pos !== null) setFocusAt(pos); };
    document.addEventListener(COMMENT_FOCUS_EVENT, onFocus);
    return () => document.removeEventListener(COMMENT_FOCUS_EVENT, onFocus);
  }, []);
  useEffect(() => {
    if (focusAt === null || load.kind !== "ready") return;
    setFocusAt(null);
    const hit = commentAt(comments, focusAt);
    if (!hit) return;
    setWalk(null);
    setPinned(hit.id);
    setCursor(hit.id);
  }, [focusAt, load, comments]);
  useEffect(() => {
    if (pinned === null) return;
    const card = [...document.querySelectorAll("[data-cid]")].find((el) => el.getAttribute("data-cid") === pinned);
    if (card && typeof card.scrollIntoView === "function") card.scrollIntoView({ block: "nearest" });
  }, [pinned]);
  // ED-CIJELI: the palette's "Sljedeći / Prethodni komentar" ask this card to step; a request made before
  // the card is ready waits for the list.
  const [stepAsk, setStepAsk] = useState<1 | -1 | null>(null);
  const stepRef = useRef<((by: 1 | -1) => void) | null>(null);
  useEffect(() => {
    const early = takeCommentStep();
    if (early !== null) setStepAsk(early);
    const onStep = (event: Event) => { if (stepOf(event) === null) return; const by = takeCommentStep(); if (by !== null) setStepAsk(by); };
    document.addEventListener(COMMENT_STEP_EVENT, onStep);
    return () => document.removeEventListener(COMMENT_STEP_EVENT, onStep);
  }, []);
  // Daniel 18. 12.: the Mentor tab's "⋯" opens the card's "more" window (MoreWindow); a request made before the card is ready waits.
  const [moreAsk, setMoreAsk] = useState(false);
  useEffect(() => {
    if (takeCommentMore()) setMoreAsk(true);
    const onMore = () => { if (takeCommentMore()) setMoreAsk(true); };
    document.addEventListener(COMMENT_MORE_EVENT, onMore);
    return () => document.removeEventListener(COMMENT_MORE_EVENT, onMore);
  }, []);
  useEffect(() => {
    if (!moreAsk || load.kind !== "ready") return;
    setMoreAsk(false);
    setDlg("more");
  }, [moreAsk, load.kind]);
  useEffect(() => {
    if (stepAsk === null || load.kind !== "ready") return;
    setStepAsk(null);
    stepRef.current?.(stepAsk);
  }, [stepAsk, load.kind]);
  useEffect(() => { if (load.kind === "ready") onSeen?.(); }, [load, onSeen]);
  // ED-38 (P2-7): the count beside the card's tab, the same open comments the print lists.
  useReportOpenComments(openForPrint(comments).length);

  if (load.kind === "loading") return <p role="status" className={styles.muted}>{t.loading}</p>;
  if (load.kind !== "ready") {
    return (
      <div className={styles.failed} data-comments-root="" data-comments-failed="">
        <p role="alert">{load.kind === "signedOut" ? t.signedOut : t.unavailable}</p>
        {load.kind !== "signedOut" && <button type="button" className={styles.retry} onClick={() => void read()}>{t.refresh}<StudentPanelIcon name="go" size={16} /></button>}
      </div>
    );
  }

  const { templates, round } = load;
  const live = comments;
  const counts = countsFor(live, role, seen);
  const sinceSubmission = submittedAt === null ? null : live.filter((c) => isNew(c, role, submittedAt)).length;
  const filtered = applyFilters(live, role, seen, turn, kindFilter, activeId ?? replyFor ?? pinned, submittedAt);
  // ED-97: in "Ovo poglavlje" the comments placed elsewhere (or whose text is gone) step aside,
  // except the one in focus and the one being answered; a link brings the whole work back.
  const byChapter = chapter !== undefined && chapter !== null && !wholeWork;
  const shown = byChapter
    ? filtered.filter((c) => c.id === activeId || c.id === replyFor || c.id === pinned || c.general || (!c.place.lost && c.place.from >= chapter.from && c.place.from < chapter.to))
    : filtered;
  const elsewhere = filtered.length - shown.length;
  // IDE-R6: a pinned card may stay visible without being new. Only matching threads
  // are destinations, including older threads with a new reply from the other side.
  const byTime = turn === "new" || turn === "submission";
  const steps = byTime ? applyFilters(shown, role, seen, turn, kindFilter, null, submittedAt) : shown;
  const at = steps.findIndex((c) => c.id === cursor);
  const step = (by: 1 | -1) => {
    // Mentor filters the already scoped list without remounting cards. Read its current filter at step time.
    const filter = listRef.current?.closest("[data-mentor-tab]")?.getAttribute("data-show");
    const next = stepTarget(steps, cursor, by, filter);
    if (!next) return;
    setCursor(next.id);
    setChosen({ id: next.id, resolved: next.resolved });
    if (!next.place.lost) onJump(next.place);
  };
  stepRef.current = step;
  const focusId = activeId ?? cursor;
  // Uredjivac-paneli: the student sees one comment whole and the rest wait under it. "Uz tekst" keeps every card at its line.
  const oneByOne = role === "student" && !alongside;
  const current = !oneByOne ? null : shown.find((c) => c.id === chosen?.id && c.resolved === chosen.resolved) ?? shown.find((c) => c.id === focusId && !c.resolved) ?? shown.find((c) => c.id === replyFor) ?? shown.find((c) => !c.resolved) ?? null;
  const cards = current ? [current, ...shown.filter((c) => c !== current)] : shown;
  const viewOf = (c: Comment) => !oneByOne ? undefined : c === current ? "current" as const : c.id === replyFor ? undefined : "waiting" as const;
  const waiting = current ? cards.find((c) => c !== current && !c.resolved) : undefined;
  // "Dalje" goes round the open comments in the list's own order.
  const next = current && !current.resolved ? stepTarget(steps.filter((c) => !c.resolved), current.id, 1) : undefined;
  const openCard = (c: Comment) => {
    focusCard.current = true;
    setChosen({ id: c.id, resolved: c.resolved });
    setPinned(c.id);
    setCursor(c.id);
    if (!c.general && !c.place.lost) onJump(c.place);
  };
  const mentorWord = role === "teacher" ? "studenta" : "mentora";

  // ED-D-PRIJEDLOG: the host places the text and asks the server; the card shows its answer and reads the list again.
  const decideSuggestion = async (c: Comment, decision: "accept" | "reject") => {
    if (!onSuggestion || busy) return;
    setBusy(true);
    let said: string;
    const why = decision === "reject" && offersReason ? reasonToSend(rejectWhy[c.id] ?? "") : undefined;
    try { said = await (why === undefined ? onSuggestion(c, decision) : onSuggestion(c, decision, why)); } catch { said = t.unknown; }
    if (!alive.current) return;
    setBusy(false);
    setMessage(said);
    void read();
  };

  const run = async (call: () => Promise<Awaited<ReturnType<typeof safely>>>, ok: string, matches: (c: Comment) => boolean = () => true) => {
    if (!port || busy) return null;
    setBusy(true);
    const answer = await safely(call, matches);
    if (!alive.current) return null;
    setBusy(false);
    if (answer.kind === "signedOut") onSessionEnd?.();
    setMessage(messageFor(answer.kind, ok));
    if (answer.kind === "ok") setLoad((l) => (l.kind === "ready" ? { ...l, comments: withComment(l.comments, answer) } : l));
    return answer;
  };

  const sendReply = async (c: Comment) => {
    if (writing.current || !abilities(c, role, submitted).reply) return;
    if (c.role === "teacher" && c.text.startsWith(firstQuestion) && evidenceOnly(draft)) {
      setMessage("Objasni kako odabrani dio rada odgovara na pitanje.");
      return;
    }
    const topic = studentTopic(c, role);
    const value = responseFor(c.id);
    if (topic === "hints" && value.example) {
      const current = examplePosition?.(value.example.place, c.place);
      const { paragraph, character } = value.example.position;
      if (!current || current.paragraph !== paragraph || current.character !== character) {
        setMessage("Odlomak se promijenio. Ponovno označi primjer ili ga ukloni iz odgovora.");
        return;
      }
    }
    const response = topic && studentBody(topic, value);
    if (response?.error) { setMessage(response.error); return; }
    const body = response ? response.body : bodyText(draft);
    if (!body) { setMessage(draft.trim() ? t.replyLong : t.replyEmpty); return; }
    const editor = replyEditor.current;
    const field = editor?.querySelector("textarea");
    const previous = new Set(c.replies.map((r) => r.id));
    setFailedReply(null);
    // An older reply with the same wording does not confirm this send.
    const answer = await run(() => port!.reply(workId, c.id, body), t.saved, (x) =>
      x.id === c.id && x.replies.some((r) => r.text === body && (role !== "student" || (r.role === role && !previous.has(r.id)))));
    if (role === "student" && (answer?.kind === "rejected" || answer?.kind === "unknown") &&
        editor && editor === replyEditor.current && field?.isConnected) {
      setFailedReply({ target: reply, unknown: answer.kind === "unknown" });
      // Never pull focus back from a different thread or the document while a request is pending.
      if (editor.contains(document.activeElement) || document.activeElement === document.body) field.focus();
    }
    if (answer?.kind === "ok") {
      setReply((active) => active === reply ? null : active);
      setResponses((current) => {
        const next = { ...current };
        delete next[responseKey(c.id)];
        return next;
      });
      if (reply?.resolve) await resolveOne(c);
    }
  };
  const resolveOne = async (c: Comment) => {
    const answer = await run(() => port!.setResolved(workId, c.id, true), t.saved, (x) => x.resolved);
    if (answer?.kind === "unexplained") setReply({ id: c.id, resolve: true });
  };
  const addHere = async (c: Comment) => {
    const place = usableSelection(selection(), now(), docSize());
    if (!place) { setMessage(t.needSelection); return; }
    await run(() => port!.addPlace(workId, c.id, place), t.alsoAdded, (x) => x.also.length > c.also.length);
  };
  const sendBack = async (c: Comment) => {
    const answer = await run(() => port!.sendBack(workId, c.id, note.trim()), t.saved, (x) => !x.resolved);
    if (answer?.kind === "ok") { setBackFor(null); setNote(""); }
  };
  const openNew = (preset?: { text: string; kind: Kind }) => {
    const place = usableSelection(selection(), now(), docSize());
    // ED-OGL-22: the sample's "Mjesto" select; without a selection the comment can still go to the whole work.
    if (!place && !port?.createGeneral) { setMessage(t.needSelection); return; }
    setForm({ text: preset?.text ?? "", kind: preset?.kind ?? "must", save: false, place, sel: place });
    setDlg("new");
  };
  const openGeneral = () => {
    setForm({ text: "", kind: "must", save: false, place: null, sel: null });
    setDlg("new");
  };
  const publish = async () => {
    const body = bodyText(form.text);
    if (body === null) return;
    if (!form.place) {
      // D49: no place in the text, the comment is on the whole work.
      if (!port?.createGeneral) return;
      const general = await run(() => port!.createGeneral!(workId, body), t.published, (x) => x.text === body);
      if (general?.kind === "ok") { setDlg(null); void read(); }
      return;
    }
    const answer = await run(() => port!.create(workId, { text: body, kind: role === "teacher" ? form.kind : null, place: form.place!, saveAsTemplate: form.save && role === "teacher" }), t.published, (x) => x.text === body);
    if (answer?.kind === "ok") { setDlg(null); void read(); }
  };
  const templateWrite = async (call: () => ReturnType<CommentsPort["saveTemplate"]>) => {
    if (!port || busy) return;
    setBusy(true);
    let answer;
    try { answer = await call(); } catch { answer = { kind: "unknown" as const }; }
    if (!alive.current) return;
    setBusy(false);
    setMessage(messageFor(answer.kind, t.saved));
    if (answer.kind === "ok") setLoad((l) => (l.kind === "ready" ? { ...l, templates: answer.templates } : l));
  };
  // Outside the time filters, the walk still covers the whole work.
  const walkSource = byTime ? steps : comments;
  const toWalk = walkList(walkSource, role, submitted);
  const resolveInWalk = async (c: Comment, raw: string): Promise<boolean> => {
    const fix = raw.trim();
    if (fix !== "") {
      const body = bodyText(fix);
      if (body === null) return false;
      const sent = await run(() => port!.reply(workId, c.id, body), t.saved, (x) => x.replies.some((r) => r.text === body));
      if (sent?.kind !== "ok") return false;
    }
    const done = await run(() => port!.setResolved(workId, c.id, true), t.saved, (x) => x.resolved);
    if (done?.kind !== "ok") return false;
    setWalk((w) => (w === null ? w : { ...w, i: w.i + 1, fixes: fix === "" ? w.fixes : { ...w.fixes, [c.id]: fix } }));
    return true;
  };
  const copyWalk = async (summary: string) => {
    try { await navigator.clipboard.writeText(summary); setMessage(t.walk.copied); } catch { setMessage(t.copyFailed); }
  };
  const copyPrint = async () => {
    try { await navigator.clipboard.writeText(printText(comments)); setMessage(t.copied); } catch { setMessage(t.copyFailed); }
  };
  const open = openForPrint(comments);
  const groups = repeated(walkSource);
  const kindTone = (k: Kind) => (k === "must" ? "warn" : k === "praise" ? "ok" : "neutral") as "warn" | "ok" | "neutral";

  return (
    <section ref={keepFocusRef} className={styles.root} aria-label={t.title} data-comments-root="">
      {/* Daniel 18. 12.: the state of the work, "Riješi redom", "Uz tekst", the scope, the filters and the old "Više" are in
          one window (MoreWindow), opened by the Mentor tab's "⋯"; the panel keeps only the cards. */}
      <h3 className="visually-hidden">{t.title} ({live.length})</h3>
      {role === "student" && !submitted && matchesSelection && (
        <StudentPlan key={workId} comments={live} stale={stale} busy={busy || stale} onJump={onJump} matches={matchesSelection}
          selected={() => usableSelection(selection(), now(), docSize())}
          send={async (c, body) => {
            if (writing.current || stale) return t.stale;
            const answer = await run(() => port!.reply(workId, c.id, body), t.saved,
              x => x.id === c.id && x.replies.some(r => r.role === "student" && r.text === body && !c.replies.some(old => old.id === r.id)));
            return answer?.kind === "ok" ? null : messageFor(answer?.kind ?? "unknown", t.saved);
          }} />
      )}
      {stale && <p role="status" className={styles.muted}>{t.stale}</p>}
      <MoreWindow open={dlg === "more"} onClose={() => setDlg((d) => (d === "more" ? null : d))} role={role} submitted={submitted}
        workLine={t.workLine(submitted, round, live.filter((c) => !c.resolved).length, submittedAt !== null)} stale={stale}
        scope={chapter === undefined ? undefined : { wholeWork, where: chapter ? chapter.title : t.noChapter, onWhole: setWholeWork }}
        filters={requiredOpen !== null || sinceSubmission !== null || showFilters(live.length, turn, kindFilter, counts.fresh)
          ? { requiredOpen, turn, onTurn: setTurn, kind: kindFilter, onKind: setKindFilter, mine: counts.mine, other: counts.other, fresh: counts.fresh, unanswered: counts.unanswered, resolved: counts.resolved, sinceSubmission, mentorWord }
          : undefined}
        alongside={{ on: alongside, available: anchorView !== undefined, onChange: setAlongside }}
        walk={walk === null ? toWalk.length : 0} onWalk={() => setWalk({ ids: toWalk, i: 0, fixes: {} })}
        onNew={() => openNew()} onGeneral={port?.createGeneral ? openGeneral : undefined} onRefresh={() => void read()}
        onRounds={() => setDlg("rounds")} onPrint={() => setDlg("print")}
        onChanges={changes ? () => setDlg("changes") : undefined} onTemplates={() => setDlg("templates")} />
      {role === "collaborator" && <p className={styles.muted}>{t.readOnly}</p>}
      {message && <p role="status" className={styles.muted}>{message}</p>}
      {/* ED-CIJELI D43 (comments2.js kinds): the route names the kind; only records without one (older ones) leave the kind filter empty, and the note says so. */}
      {(turn !== null || kindFilter !== null) && live.length > 0 && walk === null && (
        <p role="status" className={styles.muted}>{t.filters.active} <button type="button" className={styles.moreLink} onClick={() => setView(ALL_COMMENTS)}>{t.filters.showAll}</button></p>
      )}
      {kindFilter !== null && live.length > 0 && live.every((c) => c.kind === null) && <p role="status" className={styles.muted}>{t.kindsNote}</p>}
      {groups.map((g) => (
        <div key={g.key} className={styles.card}>
          <b>{t.repeated(g.total)}: {g.text}</b>
          <p>({g.open})</p>
          {(() => {
            const ids = groupWalkList(walkSource, g.key, role, submitted);
            return ids.length > 0 && walk === null
              ? <Button tone="ghost" size="dense" onClick={() => setWalk({ ids, i: 0, fixes: {} })}>{t.showInOrder}</Button>
              : null;
          })()}
        </div>
      ))}
      {walk !== null && (
        <CommentsWalk comments={comments} walk={walk} busy={busy} onJump={onJump} onResolve={resolveInWalk}
          onSkip={() => setWalk((w) => (w === null ? w : { ...w, i: w.i + 1 }))}
          onEnd={() => setWalk(null)} onCopy={(s) => void copyWalk(s)} />
      )}
      {walk === null && shown.length === 0 && <p className={styles.empty}>{(turn !== null || kindFilter !== null) && live.length > 0 ? t.filters.none : byChapter ? t.emptyHere : live.length === 0 && role === "student" && !submitted ? t.emptyAsk : t.empty}</p>}
      {walk === null && steps.length > 1 && (
        <div className={styles.actions} role="group" aria-label={t.stepGroup}>
          <Button tone="ghost" size="dense" onClick={() => step(-1)}>{t.prevComment}</Button>
          <span role="status" className={styles.muted}>{at < 0 ? t.stepNone(steps.length) : t.stepAt(at + 1, steps.length)}</span>
          <Button tone="ghost" size="dense" onClick={() => step(1)}>{t.nextComment}</Button>
        </div>
      )}
      <ul ref={listRef} className={styles.list} hidden={walk !== null}>
        {walk === null && cards.map((c) => {
          const replayParagraph = replayHref && !submitted && !stale && !c.general && !c.place.lost && !replyFor
            ? paragraphOf?.(c.place) : null;
          const can = abilities(c, role, submitted);
          const topic = replyFor === c.id && can.reply ? studentTopic(c, role) : null;
          const tn = turnOf(c);
          const label = turnLabel(tn, role);
          const toAccept = c.suggestion?.state === "pending" && !c.general && !c.place.lost && !submitted && !!onSuggestion;
          const solveNow = oneByOne && can.resolve && visited === c.id && !toAccept;
          return (
            <Fragment key={c.id}>
            {c === waiting && <li className={styles.waiting} data-waiting="">{t.waiting}</li>}
            <ThreadCard view={viewOf(c)} onOpen={{ label: t.openCard(c.text, t.card.who[c.role]), run: () => openCard(c) }} id={c.id} number={comments.indexOf(c) + 1} kind={c.kind} label={c.kind ? t.kinds[c.kind] : statusOf(c)} tone={c.kind === "must" ? "warn" : "neutral"}
              state={[c.kind ? statusOf(c) : null, label].filter(Boolean).join(", ")}
              chapter={!c.general && !c.place.lost ? chapterOf?.(c.place) : null} active={c.id === focusId} resolved={c.resolved} moreLabel={t.cardMore}
              quote={c.general ? null : oneByOne && c.suggestion?.state === "pending" ? <><del>{c.place.quote}</del> <ins>{c.suggestion.text}</ins></> : commentExcerpt(c)} onShowQuote={c.general || c.place.lost ? undefined : () => onJump(c.place)}
              foot={replyFor === c.id && can.reply ? null : (
                <>
                  {solveNow && <Button size="dense" data-act="resolve" data-main="" busy={busy} onClick={() => void resolveOne(c)}>{t.resolve}</Button>}
                  {oneByOne && !c.general && !c.place.lost && <Button tone="ghost" size="dense" data-act="rework" data-main={toAccept || solveNow ? undefined : ""} onClick={() => { setVisited(c.id); onJump(c.place); }}><StudentPanelIcon name="revise" size={16} />{t.rework}</Button>}
                  {can.reply && <Button tone="ghost" size="dense" data-act="reply" onClick={() => setReply({ id: c.id })}><StudentPanelIcon name="reply" size={16} />{t.reply}</Button>}
                  {oneByOne || c.general || c.place.lost ? null : <Button tone="ghost" size="dense" data-act="rework" onClick={() => onJump(c.place)}><StudentPanelIcon name="revise" size={16} />{t.rework}</Button>}
                  {c === current && next && next !== current && <Button tone="ghost" size="dense" data-act="next" onClick={() => openCard(next)}>{t.nextWaiting}</Button>}
                </>
              )}
              menu={replyFor === c.id && can.reply ? null : (
                <>
                  {can.quick && (["clarify", "disagree"] as const).map((q) => (
                    <Button key={q} tone="ghost" size="dense" data-act={q} onClick={() => setReply({ id: c.id, mode: q })}>{t.quick[q]}</Button>
                  ))}
                  {can.resolve && !solveNow && <Button tone="ghost" size="dense" data-act="resolve" busy={busy} onClick={() => void resolveOne(c)}>{t.resolve}</Button>}
                  {can.reopen && <Button tone="ghost" size="dense" busy={busy} onClick={() => void run(() => port!.setResolved(workId, c.id, false), t.saved, (x) => !x.resolved)}>{t.reopen}</Button>}
                  {can.confirm && <Button size="dense" busy={busy} onClick={() => void run(() => port!.confirm(workId, c.id), t.saved, (x) => x.confirmed === true)}>{t.confirm}</Button>}
                  {can.confirm && <Button tone="secondary" size="dense" onClick={() => { setBackFor(c.id); setNote(""); }}>{t.sendBack}</Button>}
                  {can.addPlace && <Button tone="ghost" size="dense" onClick={() => void addHere(c)}>{t.alsoAdd}</Button>}
                  {replayParagraph && replayHref && <CommentReplay href={replayHref} paragraph={replayParagraph} thread={c.id} inMenu />}
                  {c.general || c.subject ? null : c.place.lost ? <span className={styles.muted}>{t.textGone}</span> : <Button tone="ghost" size="dense" data-act="show" onClick={() => onJump(c.place)}>{t.show}</Button>}
                </>
              )}>
              {c.general ? <p className={styles.muted}>{t.generalNote}</p> : null}
              {!c.general && <BeforeAfter quote={c.place.quote} now={c.place.lost || !currentText ? null : currentText(c.place)} />}
              <p className={styles.body} data-comment-text="">{c.text}</p>
              {/* ED-D-PRIJEDLOG (prototype app.js): the teacher's proposed text, decided by the student while the work is open. */}
              {c.suggestion && !c.general && (
                <div className={styles.sugg} data-suggestion={c.suggestion.state}>
                  {!(oneByOne && c.suggestion.state === "pending") && <><del>{c.place.quote}</del> → <ins>{c.suggestion.text}</ins></>}
                  {c.suggestion.state !== "pending" ? (
                    <div className={`${styles.muted} ${styles.suggNote}`}>{c.suggestion.state === "accepted" ? t.suggestion.accepted : t.suggestion.rejected}
                      {c.suggestion.state === "rejected" && rejectReasonOf?.(c.suggestion.id) !== undefined && <p data-reject-reason="" dir="auto">{editorSuggestionsHr.reason.given.replace("{reason}", () => rejectReasonOf(c.suggestion!.id)!)}</p>}</div>
                  ) : role === "student" && !submitted && onSuggestion ? (
                    <div className={styles.actions}>
                      {/* A lost place cannot take the text, but the proposal can still be declined. */}
                      {!c.place.lost && <Button tone="ghost" size="dense" data-main="" busy={busy} onClick={() => void decideSuggestion(c, "accept")}>{t.suggestion.accept}</Button>}
                      <Button tone="ghost" size="dense" busy={busy} onClick={() => void decideSuggestion(c, "reject")}>{t.suggestion.reject}</Button>
                      {offersReason && <RejectReason value={rejectWhy[c.id] ?? ""} onChange={(v) => setRejectWhy((was) => ({ ...was, [c.id]: v }))} disabled={busy} />}
                    </div>
                  ) : null}
                </div>
              )}
              {c.replies.map((r) => <p key={r.id} className={styles.reply} data-role={r.role}><b className={styles.who}>{t.card.who[r.role]}</b>{r.text}</p>)}
              {c.also.length > 0 && (
                <div className={styles.also}>
                  <p className={styles.sub}>{t.alsoTitle(c.also.length)}</p>
                  {c.also.map((a, i) => a.lost ? <i key={i}>{t.alsoGone}</i> : <button key={i} type="button" className={`${styles.quote} ${styles.jump}`} onClick={() => onJump(a)}>„{a.quote}”</button>)}
                </div>
              )}
              {role === "student" && replyFor !== c.id && can.reply && (
                <>
                  {hasDraft(c.id, "reply") && <p className={styles.muted} data-reply-draft="reply">{t.unsentReply}</p>}
                  {can.quick && (["clarify", "disagree"] as const).map((mode) => hasDraft(c.id, mode) ? (
                    <Button key={mode} size="dense" tone="secondary" data-reply-draft={mode}
                      onClick={() => setReply({ id: c.id, mode })}>{t.resumeReply} · {t.quick[mode]}</Button>
                  ) : null)}
                </>
              )}
              {replyFor === c.id && can.reply ? (
                <div data-reply-editor="" ref={replyEditor}>
                  {failedReply && failedReply.target === reply && (
                    <div className={styles.muted} data-reply-recovery="">
                      <p role="status">{failedReply.unknown ? t.replyUnconfirmed : t.replyRetained}</p>
                      {failedReply.unknown && <Button tone="quiet" size="dense" onClick={() => void read()}>{t.refresh}</Button>}
                    </div>
                  )}
                  {role === "student" && c.role === "teacher" && c.text.startsWith(firstQuestion) && (
                    <div className={styles.actions}>
                      <Button tone="secondary" size="dense" disabled={busy} onClick={() => {
                        const selected = selection();
                        const quote = usableSelection(selected, now(), docSize())?.quote.trim();
                        if (!quote || quote === c.place.quote.trim()) return setMessage("Označi drugi dio rada kao dokaz za ovu tvrdnju.");
                        const position = selected?.evidencePosition?.();
                        if (!position) return setMessage("Odaberi dio teksta unutar jednog odlomka.");
                        const next = withEvidence(quote, draft, position);
                        if (next.length >= 2000) return setMessage("Skrati citat ili obrazloženje na ukupno 2000 znakova.");
                        setDraft(next);
                        setMessage("Dokaz je u odgovoru. Dodaj obrazloženje i pošalji odgovor.");
                      }}>Dodaj označeni dokaz iz rada</Button>
                    </div>
                  )}
                  {topic ? (
                    <StudentResponse topic={topic} value={responseFor(c.id)} busy={busy}
                      waitingForHint={c.replies.at(-1)?.role === "student" && c.replies.at(-1)?.text === hintRequest}
                      onExample={topic === "hints" && examplePosition ? () => {
                        const place = usableSelection(selection(), now(), docSize());
                        if (!place?.quote.trim()) return setMessage(t.needSelection);
                        const position = examplePosition(place, c.place);
                        if (!position) return setMessage("Označi primjer u drugom odlomku rada.");
                        const value = { ...responseFor(c.id), example: { place, position } };
                        setResponses((current) => ({ ...current, [responseKey(c.id)]: value }));
                        setMessage("Primjer je dodan u nacrt odgovora. Provjeri ga prije slanja.");
                      } : undefined}
                      onChange={(value) => setResponses((current) => ({ ...current, [responseKey(c.id)]: value }))}
                      onSend={() => void sendReply(c)} onCancel={() => setReply(null)} />
                  ) : (
                    <label className={styles.label}>{reply?.resolve ? t.explainLabel : t.replyLabel}
                      <textarea className={styles.field} value={draft} readOnly={busy} onChange={(e) => setDraft(e.target.value)} autoFocus
                        onKeyDown={(e) => {
                          if (e.nativeEvent.isComposing) return;
                          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void sendReply(c); }
                          if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setReply(null); }
                        }} />
                    </label>
                  )}
                  <div className={styles.actions} data-reply-actions="">
                    <Button size="dense" busy={busy} onClick={() => void sendReply(c)}>{busy ? t.sending : reply?.resolve ? t.explainSend : t.send}</Button>
                    <Button tone="secondary" size="dense" onClick={() => setReply(null)}>{t.cancel}</Button>
                  </div>
                </div>
              ) : null}
              {backFor === c.id && (
                <div>
                  <label className={styles.label}>{t.sendBackLabel}
                    <textarea className={styles.field} value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
                  </label>
                  <div className={styles.actions}>
                    <Button size="dense" busy={busy} onClick={() => void sendBack(c)}>{t.sendBack}</Button>
                    <Button tone="secondary" size="dense" onClick={() => setBackFor(null)}>{t.cancel}</Button>
                  </div>
                </div>
              )}
            </ThreadCard>
            </Fragment>
          );
        })}
      </ul>
      {walk === null && elsewhere > 0 && (
        <button type="button" className={styles.moreLink} onClick={() => setWholeWork(true)}>{t.moreElsewhere(elsewhere)}</button>
      )}

      {/* Daniel 18. 12.: every window of the card is the sample editor's #modal (sheet + ogl parts), no inline panel look. */}
      <Dialog open={dlg === "rounds"} sheet title={t.rounds} onClose={() => setDlg(null)}>
        <OglScope />
        <OglNote>{t.roundsNote}</OglNote>
        {byRound(comments, round).map((row) => (
          <OglInfoBox key={row.round} title={t.round(row.round, row.current)}>
            {row.comments.map((c) => <p key={c.id}>{c.kind ? `${t.kinds[c.kind]}: ` : ""}{c.text} ({statusOf(c)})</p>)}
          </OglInfoBox>
        ))}
        {byRound(comments, round).length === 0 && <OglEmpty>{t.noRounds}</OglEmpty>}
      </Dialog>

      <Dialog open={dlg === "print"} sheet title={t.print} onClose={() => setDlg(null)}>
        <OglScope />
        <OglNote>{open.length === 0 ? t.printEmpty : t.printCount(open.length)}</OglNote>
        <div className={styles.print}>
          {open.map((c) => (
            <div key={c.id} className={styles.printItem}>
              <blockquote className={o.excerpt}>„{c.place.quote}”</blockquote>
              <p>{c.text}</p>
            </div>
          ))}
        </div>
        <div className={o.foot}>
          <button type="button" className={o.soft} onClick={() => window.print()}>{t.printDo}</button>
          <button type="button" className={o.primary} onClick={() => void copyPrint()}>{t.printCopy}</button>
        </div>
      </Dialog>

      {changes && (
        <Dialog open={dlg === "changes"} sheet title={t.myChanges} onClose={() => setDlg(null)}>
          <OglScope />
          <OglNote>{t.myChangesNote}</OglNote>
          {dlg === "changes" && <MyChanges workId={workId} read={changes} />}
        </Dialog>
      )}

      <Dialog open={dlg === "templates"} sheet title={t.templatesTitle} onClose={() => setDlg(null)}>
        <OglScope />
        <OglNote>{t.templatesNote}</OglNote>
        {templates.length === 0 && <OglEmpty>{t.templatesEmpty}</OglEmpty>}
        {templates.map((x) => (
          <OglInfoBox key={x.id} title={t.kinds[x.kind]}>
            <p>{x.text}</p>
            <div className={`${o.flex} ${o.wrap}`}>
              <button type="button" className={o.soft} onClick={() => { setDlg(null); openNew({ text: x.text, kind: x.kind }); }}>{t.templateUse}</button>
              <button type="button" className={o.quiet} disabled={busy} onClick={() => void templateWrite(() => port!.deleteTemplate(x.id))}>{t.templateDelete}</button>
            </div>
          </OglInfoBox>
        ))}
      </Dialog>

      <Dialog open={dlg === "new"} sheet title={form.place || form.sel ? t.newTitle : t.generalTitle} initialFocus={newText} onClose={() => setDlg(null)}>
        <OglScope />
        {form.sel && port?.createGeneral && (
          <label className={o.field}><span>{t.whereLabel}</span>
            <select value={form.place ? "selection" : "general"} onChange={(e) => setForm((f) => ({ ...f, place: e.target.value === "selection" ? f.sel : null }))}>
              <option value="selection">{t.whereSelection}</option>
              <option value="general">{t.whereWork}</option>
            </select>
          </label>
        )}
        {form.place ? (
          <>
            {!port?.createGeneral && <OglNote>{t.newQuote}</OglNote>}
            <blockquote className={o.excerpt}>„{form.place.quote}”</blockquote>
          </>
        ) : <OglNote>{t.generalHint}</OglNote>}
        {role === "teacher" && form.place && (
          <div className={o.palette} role="group" aria-label={t.newKind}>
            {KINDS.map((k) => (
              <button key={k} type="button" className={o.soft} aria-pressed={form.kind === k} onClick={() => setForm((f) => ({ ...f, kind: k }))}>{t.kinds[k]}</button>
            ))}
          </div>
        )}
        <label className={o.field}><span>{t.newText}</span>
          <textarea ref={newText} rows={4} value={form.text} placeholder={t.newPlaceholder} onChange={(e) => setForm((f) => ({ ...f, text: e.target.value }))}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void publish(); }} />
        </label>
        {role === "teacher" && form.place && (
          <label className={o.check}><input type="checkbox" checked={form.save} onChange={(e) => setForm((f) => ({ ...f, save: e.target.checked }))} /><span>{t.saveAsTemplate}</span></label>
        )}
        {message && message !== t.published && <p role="alert" className={o.error}>{message}</p>}
        <div className={o.foot}>
          <button type="button" className={o.quiet} onClick={() => setDlg(null)}>{t.cancel}</button>
          <button type="button" className={o.primary} disabled={busy} aria-busy={busy || undefined} onClick={() => void publish()}>{t.publish}</button>
        </div>
      </Dialog>
    </section>
  );
}
