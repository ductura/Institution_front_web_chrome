"use client";

// WEB-2130 (prototype comments2): the Comments card. Kinds, whose move it is and filters, closing
// in two steps, quick replies, one comment on several places, a new comment on selected text and
// saved comments. A write shows success only from the server's answer (B-6); a failed write keeps
// what was typed. The collaborator only reads and comments (INVENTAR §7 t. 5).
import { Button, Chip, Dialog, PillTag } from "@ductura/ui";
import { useLayoutEffect, useEffect, useMemo, useRef, useState } from "react";

import { watchReviewUpdates } from "@/components/review-updates";
import { evidenceOnly, firstQuestion, withEvidence } from "../../defence";
import { useReportOpenComments } from "@/components/editor/layout-prefs/panel-counts";
import { speechSupport, startDictation } from "@/components/editor/addons/speech";
import { listsStartWholeWork } from "@/components/editor/layout-prefs/preferences";

import { commentReturn } from "../../teacher/n09/entry";
import { CommentReplay } from "./CommentReplay";
import { stepTarget } from "./step-target";
import { ASK_COMMENT_EVENT, askedComment, takeAskedComment } from "./ask-comment";
import { COMMENT_STEP_EVENT, stepOf, takeCommentStep } from "./comment-step";
import { COMMENT_FOCUS_EVENT, cardPosition, commentAt, takeCommentFocus } from "./comment-card";
import styles from "./comments.module.css";
import { cssZoomOf } from "@ductura/ui";
import { commentTop, type AnchorView } from "../marks/comment-anchors";
import { MyChanges, type ReadMyChanges } from "./my-changes";
import { commentsHr as t } from "./messages.hr";
import { StudentPlan } from "./StudentPlan";
import { CommentsWalk, type WalkState } from "./walk";
import { StudentResponse, hintRequest, initialResponse, studentBody, studentTopic, type ExamplePosition, type ResponseDraft } from "./StudentResponse";
import {
  KINDS, abilities, applyFilters, bodyText, byRound, countsFor, groupWalkList, isMine, messageFor, openForPrint, printText, quickReply,
  repeated, safely, showFilters, statusOf, turnLabel, turnOf, usableSelection, walkList, withComment,
  type Comment, type CommentsPort, type Kind, type Place, type Read, type Role, type Selection, type TurnFilter,
} from "./model";

export { requestCommentStep } from "./comment-step";

type Load = { kind: "loading" } | Read;
type Dlg = "rounds" | "print" | "templates" | "new" | "changes" | null;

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

export function CommentsPanel({ onLoad, replayHref, paragraphOf, workId, role, submitted = false, port, selection, matchesSelection, examplePosition, docSize, currentText, activeId, seen = 0, onJump, onSessionEnd, onSeen, now = Date.now, changes, chapter, chapterOf, projectPlace, anchorView, onSuggestion, onLinked }: {
  /** STUD-4: the heading a comment's place lies under (the Mentor card's head shows it, muted); absent, the card shows none. */
  chapterOf?: (place: Place) => string | null;
  /** D38: the editor view, to find each comment's line; absent, "Uz tekst" is off. */
  anchorView?: () => AnchorView | null;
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
  onJump: (place: Place) => void; onSessionEnd?: () => void; onSeen?: () => void; now?: () => number;
  /** ED-42: the student's own changes since the last review; absent, the menu has no such item. */
  changes?: ReadMyChanges;
  /** ED-97: absent, the card has no "Ovo poglavlje / Cijeli rad" scope (a view without the text). */
  chapter?: ChapterScope;
  /** ED-D-PRIJEDLOG: decides a comment's suggestion and answers the message to show; absent, the card offers no decision. */
  onSuggestion?: (c: Comment, decision: "accept" | "reject") => Promise<string>;
  /** ED-D-PRIJEDLOG: the suggestion ids the comments carry, so the host does not show them twice. */
  onLinked?: (ids: ReadonlySet<string>) => void;
}) {
  const [load, setLoad] = useState<Load>({ kind: "loading" });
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
  const [turn, setTurn] = useState<TurnFilter>(null);
  const [kindFilter, setKindFilter] = useState<Kind | null>(null);
  // SessionComments remounts on a document or session change. Every thread keeps
  // separate unsent replies for ordinary writing, clarification and disagreement.
  const [reply, setReply] = useState<{ id: string; mode?: "clarify" | "disagree" } | null>(null);
  const replyFor = reply?.id ?? null;
  const [responses, setResponses] = useState<Record<string, ResponseDraft>>({});
  const responseKey = (id: string) => JSON.stringify([id, reply?.mode ?? "reply"]);
  const responseFor = (id: string) => responses[responseKey(id)] ?? initialResponse(reply?.mode ? quickReply(reply.mode) : "");
  const draft = reply ? responseFor(reply.id).text : "";
  const setDraft = (text: string) => {
    if (reply) setResponses((current) => ({ ...current, [responseKey(reply.id)]: initialResponse(text) }));
  };
  const [backFor, setBackFor] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [dlg, setDlg] = useState<Dlg>(null);
  const [form, setForm] = useState<{ text: string; kind: Kind; save: boolean; place: Place | null }>({ text: "", kind: "must", save: false, place: null });
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setWriting] = useState(false);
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
  const [walk, setWalk] = useState<WalkState | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  // ED-CIJELI D55: dictation into the new-comment text; stops when the dialog closes.
  const [dictating, setDictating] = useState(false);
  const [dictateNote, setDictateNote] = useState<string | null>(null);
  const stopDictation = useRef<(() => void) | null>(null);
  const toggleDictation = () => {
    if (stopDictation.current) { stopDictation.current(); return; }
    setDictateNote(null);
    const stop = startDictation(
      (phrase) => setForm((f) => ({ ...f, text: f.text ? `${f.text} ${phrase}` : phrase })),
      (reason) => {
        stopDictation.current = null;
        if (!alive.current) return;
        setDictating(false);
        setDictateNote(reason === "denied" ? t.dictateDenied : reason === "failed" ? t.dictateFailed : null);
      },
    );
    if (stop) { stopDictation.current = stop; setDictating(true); }
  };
  useEffect(() => { if (dlg !== "new") stopDictation.current?.(); }, [dlg]);
  useEffect(() => () => { stopDictation.current?.(); }, []);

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
    setForm({ text: asked, kind: "must", save: false, place });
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
  useEffect(() => {
    if (stepAsk === null || load.kind !== "ready") return;
    setStepAsk(null);
    stepRef.current?.(stepAsk);
  }, [stepAsk, load.kind]);
  useEffect(() => () => { onSeen?.(); }, [onSeen]);
  // ED-38 (P2-7): the count beside the card's tab, the same open comments the print lists.
  useReportOpenComments(openForPrint(comments).length);

  if (load.kind === "loading") return <p role="status" className={styles.muted}>{t.loading}</p>;
  if (load.kind !== "ready") {
    return (
      <div className={styles.root}>
        <p role="alert" className={styles.error}>{load.kind === "signedOut" ? t.signedOut : t.unavailable}</p>
        {load.kind !== "signedOut" && <Button tone="quiet" onClick={() => void read()}>{t.refresh}</Button>}
      </div>
    );
  }

  const { templates, round } = load;
  const live = comments;
  const counts = countsFor(live, role, seen);
  const filtered = applyFilters(live, role, seen, turn, kindFilter, activeId ?? replyFor ?? pinned);
  // ED-97: in "Ovo poglavlje" the comments placed elsewhere (or whose text is gone) step aside,
  // except the one in focus and the one being answered; a link brings the whole work back.
  const byChapter = chapter !== undefined && chapter !== null && !wholeWork;
  const shown = byChapter
    ? filtered.filter((c) => c.id === activeId || c.id === replyFor || c.id === pinned || c.general || (!c.place.lost && c.place.from >= chapter.from && c.place.from < chapter.to))
    : filtered;
  const elsewhere = filtered.length - shown.length;
  const at = shown.findIndex((c) => c.id === cursor);
  const step = (by: 1 | -1) => {
    // Mentor filters the already scoped list without remounting cards. Read its current filter at step time.
    const filter = listRef.current?.closest("[data-mentor-tab]")?.getAttribute("data-show");
    const next = stepTarget(shown, cursor, by, filter);
    if (!next) return;
    setCursor(next.id);
    if (!next.place.lost) onJump(next.place);
    const card = [...document.querySelectorAll("[data-cid]")].find((el) => el.getAttribute("data-cid") === next.id);
    if (card && typeof card.scrollIntoView === "function") card.scrollIntoView({ block: "nearest" });
  };
  stepRef.current = step;
  const focusId = activeId ?? (at >= 0 ? cursor : null);
  const mentorWord = role === "teacher" ? "studenta" : "mentora";

  // ED-D-PRIJEDLOG: the host places the text and asks the server; the card shows its answer and reads the list again.
  const decideSuggestion = async (c: Comment, decision: "accept" | "reject") => {
    if (!onSuggestion || busy) return;
    setBusy(true);
    let said: string;
    try { said = await onSuggestion(c, decision); } catch { said = t.unknown; }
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
    if (!body) return;
    const answer = await run(() => port!.reply(workId, c.id, body), t.saved, (x) => x.replies.some((r) => r.text === body));
    if (answer?.kind === "ok") {
      setReply((active) => active === reply ? null : active);
      setResponses((current) => {
        const next = { ...current };
        delete next[responseKey(c.id)];
        return next;
      });
    }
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
    if (!place) { setMessage(t.needSelection); return; }
    setForm({ text: preset?.text ?? "", kind: preset?.kind ?? "must", save: false, place });
    setDlg("new");
  };
  const openGeneral = () => {
    setForm({ text: "", kind: "must", save: false, place: null });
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
  const toWalk = walkList(comments, role, submitted);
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
  const chip = (label: string, on: boolean, click: () => void, key?: Kind) => (
    <Chip key={key} pressed={on} onClick={click}>{label}</Chip>
  );
  const open = openForPrint(comments);
  const groups = repeated(comments);
  const kindTone = (k: Kind) => (k === "must" ? "warn" : k === "praise" ? "ok" : "neutral") as "warn" | "ok" | "neutral";

  return (
    <section className={styles.root} aria-label={t.title} data-comments-root="">
      {/* The prototype's order (right.js, comments2.js): the state of the work, "Riješi redom", "Više", "Uz tekst", the scope, the cards.
          What the prototype has no place for (new and general comment, the explanation of the card) is in the closed "Više". */}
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
      <p className={styles.muted} data-work-line="">{t.workLine(submitted, round, live.filter((c) => !c.resolved).length)}</p>
      {stale && <p role="status" className={styles.muted}>{t.stale}</p>}
      {walk === null && toWalk.length > 0 && (
        <Button tone="secondary" size="dense" onClick={() => setWalk({ ids: toWalk, i: 0, fixes: {} })}>{t.walk.start(toWalk.length)}</Button>
      )}
      <div className={styles.bar}>
        <details className={styles.more}>
          <summary>{t.more}</summary>
          <div className={styles.menu}>
            {!submitted && <button type="button" onClick={() => openNew()}>{t.newTitle}</button>}
            {!submitted && port?.createGeneral && <button type="button" onClick={openGeneral}>{t.generalTitle}</button>}
            <button type="button" onClick={() => void read()}>{t.refresh}</button>
            <button type="button" onClick={() => setDlg("rounds")}>{t.rounds}</button>
            <button type="button" onClick={() => setDlg("print")}>{t.print}</button>
            {role === "student" && changes && <button type="button" onClick={() => setDlg("changes")}>{t.myChangesMenu}</button>}
            {role === "teacher" && <button type="button" onClick={() => setDlg("templates")}>{t.templatesTitle}</button>}
            {/* ED-CIJELI D51: "Dnevnik" of the rework has no route yet, so it is shown disabled with the reason. */}
            {role === "student" && <button type="button" disabled title={t.journalWaiting}>{t.journal}</button>}
            {role === "student" && <p className={styles.muted}>{t.journalWaiting}</p>}
            <p className={styles.muted}>{t.noteScope}</p>
          </div>
        </details>
      </div>
      <div className={styles.row} data-alongside-row="">
        <Button tone="secondary" size="dense" disabled={!anchorView} aria-pressed={alongside} title={anchorView ? undefined : t.alongsideOff}
          onClick={() => setAlongside((on) => !on)}>{t.alongside}</Button>
        <span className={styles.muted}>{t.alongsideHint}</span>
      </div>
      {chapter !== undefined && (
        <div className={styles.scope}>
          <div role="group" aria-label={t.scope}>
            <Chip pressed={!wholeWork} onClick={() => setWholeWork(false)}>{t.scopeChapter}</Chip>
            <Chip pressed={wholeWork} onClick={() => setWholeWork(true)}>{t.scopeWork}</Chip>
          </div>
          {!wholeWork && <p className={styles.muted} data-scope-where="">{chapter ? chapter.title : t.noChapter}</p>}
        </div>
      )}
      {role === "collaborator" && <p className={styles.muted}>{t.readOnly}</p>}
      {message && <p role="status" className={styles.muted}>{message}</p>}
      {showFilters(live.length, turn, kindFilter, counts.fresh) && (
        <div className={styles.tools} role="group" aria-label={t.title}>
          {chip(t.filters.mine(counts.mine), turn === "mine", () => setTurn(turn === "mine" ? null : "mine"))}
          {chip(t.filters.waitingFor(mentorWord, counts.other), turn === "other", () => setTurn(turn === "other" ? null : "other"))}
          {counts.fresh > 0 && chip(t.filters.fresh(counts.fresh), turn === "new", () => setTurn(turn === "new" ? null : "new"))}
          {KINDS.map((k) => chip(t.kinds[k], kindFilter === k, () => setKindFilter(kindFilter === k ? null : k), k))}
        </div>
      )}
      {/* ED-CIJELI D43 (comments2.js kinds): the route names the kind; only records without one (older ones) leave the kind filter empty, and the note says so. */}
      {kindFilter !== null && live.length > 0 && live.every((c) => c.kind === null) && <p role="status" className={styles.muted}>{t.kindsNote}</p>}
      {groups.map((g) => (
        <div key={g.key} className={`${styles.card} ${styles.note}`}>
          <b>{t.repeated(g.total)}: {g.text}</b>
          <p>({g.open})</p>
          {(() => {
            const ids = groupWalkList(comments, g.key, role, submitted);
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
      {walk === null && shown.length === 0 && <p className={styles.muted}>{byChapter ? t.emptyHere : t.empty}</p>}
      {walk === null && shown.length > 1 && (
        <div className={styles.actions} role="group" aria-label={t.stepGroup}>
          <Button tone="ghost" size="dense" onClick={() => step(-1)}>{t.prevComment}</Button>
          <span role="status" className={styles.muted}>{at < 0 ? t.stepNone(shown.length) : t.stepAt(at + 1, shown.length)}</span>
          <Button tone="ghost" size="dense" onClick={() => step(1)}>{t.nextComment}</Button>
        </div>
      )}
      <ul ref={listRef} className={styles.list} hidden={walk !== null}>
        {walk === null && shown.map((c) => {
          const replayParagraph = replayHref && !submitted && !stale && !c.general && !c.place.lost && !replyFor
            ? paragraphOf?.(c.place) : null;
          const can = abilities(c, role, submitted);
          const topic = replyFor === c.id && can.reply ? studentTopic(c, role) : null;
          const tn = turnOf(c);
          const label = turnLabel(tn, role);
          return (
            <li key={c.id} className={`${styles.card} ${c.id === focusId ? styles.active : ""} ${c.kind === "praise" ? styles.praise : ""}`} data-cid={c.id} data-comment-kind={c.kind} data-resolved={c.resolved ? "" : undefined}>
              <div className={styles.meta}>
                {c.kind && <PillTag tone={kindTone(c.kind)}>{t.kinds[c.kind]}</PillTag>}
                {/* STUD-4: only the Mentor tab shows it (right/right-panel.css); a <small>, so the pill rules do not catch it. */}
                {!c.general && !c.place.lost && chapterOf?.(c.place) ? <small className={styles.muted} data-card-chapter="">{chapterOf(c.place)}</small> : null}
                <PillTag tone={c.resolved ? "ok" : "neutral"}>{statusOf(c)}</PillTag>
                {label && <PillTag tone={isMine(tn, role) ? "me" : "neutral"}>{label}</PillTag>}
                {/* STUD-4: the Mentor tab's card menu ("⋯"); toggled there (right/MentorTab), hidden everywhere else. */}
                <button type="button" className={styles.dots} data-card-dots="" aria-haspopup="true" aria-expanded="false" aria-label={t.cardMore}>⋯</button>
              </div>
              {c.general ? <p className={styles.muted}>{t.generalNote}</p> : <p className={styles.quote}>„{c.place.quote}”</p>}
              {!c.general && <BeforeAfter quote={c.place.quote} now={c.place.lost || !currentText ? null : currentText(c.place)} />}
              <p className={styles.body}>{c.text}</p>
              {/* ED-D-PRIJEDLOG (prototype app.js): the teacher's proposed text, decided by the student while the work is open. */}
              {c.suggestion && !c.general && (
                <div className={styles.sugg} data-suggestion={c.suggestion.state}>
                  <del>{c.place.quote}</del> → <ins>{c.suggestion.text}</ins>
                  {c.suggestion.state !== "pending" ? (
                    <div className={`${styles.muted} ${styles.suggNote}`}>{c.suggestion.state === "accepted" ? t.suggestion.accepted : t.suggestion.rejected}</div>
                  ) : role === "student" && !submitted && onSuggestion ? (
                    <div className={styles.actions}>
                      {/* A lost place cannot take the text, but the proposal can still be declined. */}
                      {!c.place.lost && <Button tone="ghost" size="dense" busy={busy} onClick={() => void decideSuggestion(c, "accept")}>{t.suggestion.accept}</Button>}
                      <Button tone="ghost" size="dense" busy={busy} onClick={() => void decideSuggestion(c, "reject")}>{t.suggestion.reject}</Button>
                    </div>
                  ) : null}
                </div>
              )}
              {c.replies.map((r) => <p key={r.id} className={styles.reply}>{r.text}</p>)}
              <div className={styles.actions} data-jump-row="">
                {replayParagraph && replayHref && <CommentReplay href={replayHref} paragraph={replayParagraph} thread={c.id} />}
                {c.general ? null : c.place.lost ? <span className={styles.muted}>{t.textGone}</span> : <Button tone="ghost" size="dense" data-act="show" onClick={() => onJump(c.place)}>{t.show}</Button>}
              </div>
              {c.also.length > 0 && (
                <div className={styles.also}>
                  <p className={styles.sub}>{t.alsoTitle(c.also.length)}</p>
                  {c.also.map((a, i) => a.lost ? <i key={i}>{t.alsoGone}</i> : <button key={i} type="button" className={`${styles.quote} ${styles.jump}`} onClick={() => onJump(a)}>„{a.quote}”</button>)}
                </div>
              )}
              {replyFor === c.id && can.reply ? (
                <div>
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
                    <label className={styles.label}>{t.replyLabel}
                      <textarea className={styles.field} value={draft} readOnly={busy} onChange={(e) => setDraft(e.target.value)} autoFocus
                        onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void sendReply(c); if (e.key === "Escape") setReply(null); }} />
                    </label>
                  )}
                  <div className={styles.actions}>
                    <Button size="dense" busy={busy} onClick={() => void sendReply(c)}>{busy ? t.sending : t.send}</Button>
                    <Button tone="secondary" size="dense" onClick={() => setReply(null)}>{t.cancel}</Button>
                  </div>
                </div>
              ) : (
                <div className={styles.actions}>
                  {can.reply && <Button tone="ghost" size="dense" data-act="reply" onClick={() => setReply({ id: c.id })}>{t.reply}</Button>}
                  {c.general || c.place.lost ? null : <Button tone="ghost" size="dense" data-act="rework" className={styles.rework} onClick={() => onJump(c.place)}>{t.rework}</Button>}
                  {can.quick && (["clarify", "disagree"] as const).map((q) => (
                    <Chip key={q} data-act={q} onClick={() => setReply({ id: c.id, mode: q })}>{t.quick[q]}</Chip>
                  ))}
                  {can.resolve && <Button tone="ghost" size="dense" data-act="resolve" busy={busy} onClick={() => void run(() => port!.setResolved(workId, c.id, true), t.saved, (x) => x.resolved)}>{t.resolve}</Button>}
                  {can.reopen && <Button tone="ghost" size="dense" busy={busy} onClick={() => void run(() => port!.setResolved(workId, c.id, false), t.saved, (x) => !x.resolved)}>{t.reopen}</Button>}
                  {can.confirm && <Button size="dense" busy={busy} onClick={() => void run(() => port!.confirm(workId, c.id), t.saved, (x) => x.confirmed === true)}>{t.confirm}</Button>}
                  {can.confirm && <Button tone="secondary" size="dense" onClick={() => { setBackFor(c.id); setNote(""); }}>{t.sendBack}</Button>}
                  {can.addPlace && <Button tone="ghost" size="dense" onClick={() => void addHere(c)}>{t.alsoAdd}</Button>}
                </div>
              )}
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
            </li>
          );
        })}
      </ul>
      {walk === null && elsewhere > 0 && (
        <button type="button" className={styles.moreLink} onClick={() => setWholeWork(true)}>{t.moreElsewhere(elsewhere)}</button>
      )}

      <Dialog open={dlg === "rounds"} title={t.rounds} onClose={() => setDlg(null)} actions={<Button tone="quiet" onClick={() => setDlg(null)}>{t.cancel}</Button>}>
        <p className={styles.muted}>{t.roundsNote}</p>
        {byRound(comments, round).map((row) => (
          <div key={row.round}>
            <h4 className={styles.ptitle}>{t.round(row.round, row.current)}</h4>
            <ul className={styles.list}>{row.comments.map((c) => <li key={c.id} className={styles.printItem}>{c.kind ? `${t.kinds[c.kind]}: ` : ""}{c.text} ({statusOf(c)})</li>)}</ul>
          </div>
        ))}
        {byRound(comments, round).length === 0 && <p className={styles.muted}>{t.noRounds}</p>}
      </Dialog>

      <Dialog open={dlg === "print"} title={t.print} onClose={() => setDlg(null)}
        actions={<><Button onClick={() => void copyPrint()}>{t.printCopy}</Button><Button tone="quiet" onClick={() => window.print()}>{t.printDo}</Button></>}>
        <p className={styles.muted}>{open.length === 0 ? t.printEmpty : t.printCount(open.length)}</p>
        <div className={styles.print}>
          {open.map((c) => (
            <div key={c.id} className={styles.printItem}>
              <blockquote>„{c.place.quote}”</blockquote>
              <p>{c.text}</p>
            </div>
          ))}
        </div>
      </Dialog>

      {changes && (
        <Dialog open={dlg === "changes"} title={t.myChanges} onClose={() => setDlg(null)} actions={<Button tone="quiet" onClick={() => setDlg(null)}>{t.cancel}</Button>}>
          <p className={styles.muted}>{t.myChangesNote}</p>
          {dlg === "changes" && <MyChanges workId={workId} read={changes} />}
        </Dialog>
      )}

      <Dialog open={dlg === "templates"} title={t.templatesTitle} onClose={() => setDlg(null)} actions={<Button tone="quiet" onClick={() => setDlg(null)}>{t.cancel}</Button>}>
        <p className={styles.muted}>{t.templatesNote}</p>
        {templates.length === 0 && <p className={styles.muted}>{t.templatesEmpty}</p>}
        <ul className={styles.list}>
          {templates.map((x) => (
            <li key={x.id} className={styles.card}>
              <p className={styles.body}>{x.text} <PillTag tone={kindTone(x.kind)}>{t.kinds[x.kind]}</PillTag></p>
              <div className={styles.actions}>
                <Button tone="ghost" size="dense" onClick={() => { setDlg(null); openNew({ text: x.text, kind: x.kind }); }}>{t.templateUse}</Button>
                <Button tone="ghost" size="dense" busy={busy} onClick={() => void templateWrite(() => port!.deleteTemplate(x.id))}>{t.templateDelete}</Button>
              </div>
            </li>
          ))}
        </ul>
      </Dialog>

      <Dialog open={dlg === "new"} title={form.place ? t.newTitle : t.generalTitle} onClose={() => setDlg(null)} error={message && message !== t.published ? message : undefined}
        actions={<><Button busy={busy} onClick={() => void publish()}>{t.publish}</Button><Button tone="quiet" onClick={() => setDlg(null)}>{t.cancel}</Button></>}>
        {form.place ? (
          <>
            <p className={styles.muted}>{t.newQuote}</p>
            <p className={styles.quote}>„{form.place.quote}”</p>
          </>
        ) : <p className={styles.muted}>{t.generalHint}</p>}
        {role === "teacher" && form.place && (
          <div className={styles.kind} role="group" aria-label={t.newKind}>
            {KINDS.map((k) => (
              <button key={k} type="button" aria-pressed={form.kind === k} onClick={() => setForm((f) => ({ ...f, kind: k }))}>{t.kinds[k]}</button>
            ))}
          </div>
        )}
        <label className={styles.label}>{t.newText}
          <textarea className={styles.field} value={form.text} placeholder={t.newPlaceholder} onChange={(e) => setForm((f) => ({ ...f, text: e.target.value }))}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void publish(); }} />
        </label>
        {/* ED-CIJELI D55 (comments2.js): "Diktiraj" fills the comment; the browser does the recognition. */}
        <div className={styles.actions}>
          <Button tone="ghost" size="dense" aria-pressed={dictating} disabled={!speechSupport().dictation} onClick={toggleDictation}>{dictating ? t.dictateStop : t.dictate}</Button>
          {!speechSupport().dictation && <span className={styles.muted}>{t.dictateOff}</span>}
          {dictating && <span role="status" className={styles.muted}>{t.dictateOn}</span>}
          {dictateNote && <span role="status" className={styles.muted}>{dictateNote}</span>}
        </div>
        {role === "teacher" && form.place && <label className={styles.label}><input type="checkbox" checked={form.save} onChange={(e) => setForm((f) => ({ ...f, save: e.target.checked }))} /> {t.saveAsTemplate}</label>}
      </Dialog>
    </section>
  );
}
