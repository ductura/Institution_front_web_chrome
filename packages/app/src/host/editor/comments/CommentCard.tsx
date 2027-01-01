"use client";

// ED-98 (prototype text2.js `#t2card`, INVENTAR „Kartica komentara”): up to the panel drawer (1160 px) a tap on a comment
// in the text opens a card at the bottom of the screen: who wrote it, its kind, "i od N" or "riješeno",
// the text with the last two replies, ‹ › through the open comments, "Odgovori" (the Comments card in
// the panel) and "Riješeno" while the work can be written. Esc closes it.
// The host reads the comments over the same port as the panel and lights their places in the text.
import { Button, PillTag } from "@ductura/ui";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { watchSessionEnd, type SessionWatch } from "@/client/session-end";
import type { SessionMark } from "@/client/session-marks";
import { watchReviewUpdates } from "@/components/review-updates";
import { useEscLayer } from "@/components/editor/esc-layers";
import { useReadingView } from "@/components/editor/reading-view";
import { requestPanel } from "@/components/editor/layout-prefs/open-panel";
import { useLocalEditor, useLocalSignedOut } from "@/components/editor/LocalDocument";
import { createSaveMirror } from "@/components/editor/save-state/save-mirror";
import { useSettledDoc } from "@/components/editor/use-editor-read";
import { anchorRange, commentHighlightKey, commentHighlightPlugin } from "../../../../../editor-core/src/editor/comment-anchor.ts";

import { COMMENT_CARD_EVENT, cardFits, cardPosition, commentAt } from "./comment-card";
import styles from "./comments.module.css";
import { commentsHr as t } from "./messages.hr";
import { abilities, type Comment } from "./model";
import { feedKey, type StudentFeed } from "./student-feed";
import { commentsPort } from "./port";
import { bindCommentScope } from "./guard-node";
import { INLINE_MAX_WIDTH, inlineCards, inlineCommentKey, inlineCommentPlugin } from "./comment-inline";

/** The open comments placed in the text, in the order of the text. */
export function openInText(comments: readonly Comment[]): Comment[] {
  return comments.filter((c) => !c.resolved && !c.place.lost).sort((a, b) => a.place.from - b.place.from);
}

// ED-119: the comment at a position moved to comment-card (the panel asks for it too); kept here for callers.
export { commentAt };

export function CommentCard({ comment, comments, submitted, busy, unexplained, onClose, onStep, onReply, onResolve }: {
  comment: Comment; comments: readonly Comment[]; submitted: boolean; busy?: boolean;
  /** OC-40: the server asked for a change of the text or an explanation. */
  unexplained?: boolean;
  onClose: () => void; onStep: (by: 1 | -1) => void; onReply: () => void; onResolve: () => void;
}) {
  const open = openInText(comments);
  const i = open.findIndex((c) => c.id === comment.id);
  const can = abilities(comment, "student", submitted);
  const replies = comment.replies;
  useEscLayer(true, onClose, { background: true });
  return (
    <div className={styles.card2} role="dialog" aria-label={t.card.labelBy(t.card.who[comment.role])} data-comment-card="">
      <div className={styles.card2Head}>
        <b>{t.card.who[comment.role]}</b>
        {comment.kind && <PillTag tone="neutral">{t.kinds[comment.kind]}</PillTag>}
        <span className={styles.muted}>{i >= 0 ? t.card.at(i + 1, open.length) : t.status.resolved}</span>
        <span className={styles.grow} />
        <Button tone="quiet" size="dense" aria-label={t.card.close} onClick={onClose}>✕</Button>
      </div>
      <div className={styles.card2Body}>
        <p>{comment.text}</p>
        {replies.slice(-2).map((r) => <p key={r.id} className={styles.card2Reply}><b>{t.card.who[r.role]}</b> {r.text}</p>)}
        {replies.length > 2 && <p className={styles.muted}>{t.card.earlier(replies.length - 2)}</p>}
        {unexplained && <p role="status" className={styles.muted}>{t.unexplained}</p>}
      </div>
      <div className={styles.card2Foot}>
        {open.length > 1 && <>
          <Button tone="secondary" size="dense" aria-label={t.prevComment} onClick={() => onStep(-1)}>‹</Button>
          <Button tone="secondary" size="dense" aria-label={t.nextComment} onClick={() => onStep(1)}>›</Button>
        </>}
        <span className={styles.grow} />
        <Button tone="secondary" size="dense" onClick={onReply}>{t.reply}</Button>
        {can.resolve && <Button size="dense" disabled={busy} onClick={onResolve}>{t.card.resolve}</Button>}
      </div>
    </div>
  );
}

// Like the save indicator, the current card owns the readout while it is mounted.
// Only the confirmed count leaves the card, never a thread or a reply draft.
const openTotals = createSaveMirror<{ editor: ReturnType<typeof useLocalEditor>; documentId: string; count: number | null }>();

export function useOpenCommentTotal(editor: ReturnType<typeof useLocalEditor>, documentId: string) {
  const total = openTotals.useValue();
  return editor && total?.editor === editor && total.documentId === documentId ? total.count : null;
}

/** Mounted beside the marks host, inside the work's editor: highlights and the card. */
type CardProps = { feed?: StudentFeed; documentId: string; session: SessionMark | null };

export function CommentCardHost(props: CardProps) {
  if (useLocalSignedOut()) return null;
  return <SessionCard key={feedKey(props.documentId, props.session)} {...props} />;
}

function SessionCard({ feed, documentId, session }: CardProps) {
  const editor = useLocalEditor();
  const key = feedKey(documentId, session);
  const [source, setSource] = useState<{ comments: readonly Comment[]; anchorOf: ReturnType<typeof commentsPort>["anchorOf"] } | null>(null);
  // Match the work summary in CommentsPanel, including general and unplaced threads.
  const count = useMemo(() => source ? source.comments.filter((c) => !c.resolved).length : null, [source]);
  openTotals.usePublish(useMemo(() => ({ editor, documentId, count }), [editor, documentId, count]));
  // Once typing pauses: the lit places follow the text by themselves (the plugin maps them), and lighting them again
  // after every letter sent one more transaction per letter (Daniel 7. 12.: letters lagged).
  const doc = useSettledDoc(editor);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [unexplained, setUnexplained] = useState<string | null>(null);
  const [width, setWidth] = useState(() => (typeof window === "undefined" ? 0 : window.innerWidth));
  const watchRef = useRef<SessionWatch | null>(null);
  const tag = session?.tag ?? null;
  const at = session?.at ?? 0;
  const clear = useCallback(() => { setSource(null); setActiveId(null); }, []);
  useLayoutEffect(() => {
    const watch = watchSessionEnd(tag === null ? null : { tag, at }, clear);
    watchRef.current = watch;
    return () => { watch.close(); if (watchRef.current === watch) watchRef.current = null; };
  }, [tag, at, clear]);
  const current = useCallback(() => watchRef.current !== null && !watchRef.current.ended(), []);
  useLayoutEffect(() => {
    if (editor) return bindCommentScope(editor, { documentId, current });
  }, [editor, documentId, current]);
  const port = useMemo(() => commentsPort({ current }), [current]);
  // The port remembers anchors by their original place object. Project new places without replacing those keys.
  const comments = useMemo(() => {
    if (!source || !doc) return [];
    return source.comments.map((comment) => {
      const anchor = source.anchorOf(comment.place);
      const range = anchor && anchorRange(doc, anchor);
      return range ? { ...comment, place: { ...comment.place, ...range, lost: false } } : { ...comment, place: { ...comment.place, lost: true } };
    });
  }, [doc, source]);

  const updates = useRef<ReturnType<typeof watchReviewUpdates> | null>(null);
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const sync = () => {
      if (!current()) return;
      const panel = feed?.snapshot();
      if (panel?.key === key) {
        updates.current?.stop();
        updates.current = null;
        if (panel.load.kind === "ready") setSource({ comments: panel.load.comments, anchorOf: panel.anchorOf });
        else if (panel.load.kind === "forbidden" || panel.load.kind === "signedOut") clear();
        return;
      }
      updates.current ??= watchReviewUpdates({
        current,
        intervalMs: 15_000,
        read: () => port.read(documentId),
        receive: (result) => {
          if (result.kind === "ready") setSource({ comments: result.comments, anchorOf: port.anchorOf });
          else if (result.kind !== "unavailable") clear();
        },
      });
    };
    const unsubscribe = feed?.subscribe(sync);
    sync();
    return () => { unsubscribe?.(); updates.current?.stop(); updates.current = null; };
  }, [editor, port, documentId, current, clear, feed, key]);

  // The places of the open comments, lit in the text (the same decoration the marks host reads).
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const own = !commentHighlightKey.get(editor.state);
    if (own) editor.registerPlugin(commentHighlightPlugin());
    return () => { if (own && !editor.isDestroyed) editor.unregisterPlugin(commentHighlightKey); };
  }, [editor]);
  useEffect(() => {
    if (!editor || editor.isDestroyed || editor.state.doc !== doc || !commentHighlightKey.get(editor.state)) return;
    const ranges = openInText(comments).map((c) => ({ from: c.place.from, to: c.place.to }));
    const placed = commentHighlightKey.getState(editor.state)?.find();
    if (placed?.length === ranges.length && placed.every((item, i) => item.from === ranges[i]!.from && item.to === ranges[i]!.to)) return;
    editor.view.dispatch(editor.state.tr.setMeta(commentHighlightKey, ranges).setMeta("addToHistory", false));
  }, [editor, doc, comments]);

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  useEffect(() => {
    const onAsk = (event: Event) => {
      const pos = cardPosition(event);
      const hit = pos === null ? null : commentAt(comments, pos);
      if (hit) setActiveId(hit.id);
    };
    document.addEventListener(COMMENT_CARD_EVENT, onAsk);
    return () => document.removeEventListener(COMMENT_CARD_EVENT, onAsk);
  }, [comments]);

  // IDE-T1: reading on a phone: the open comments stand under their paragraphs.
  const reading = useReadingView();
  const inline = reading && width > 0 && width <= INLINE_MAX_WIDTH;
  const reply = useCallback((id: string) => {
    setActiveId(null);
    requestPanel("comments");
    window.setTimeout(() => {
      const found = [...document.querySelectorAll("[data-cid]")].find((el) => el.getAttribute("data-cid") === id);
      if (found && typeof found.scrollIntoView === "function") found.scrollIntoView({ block: "nearest" });
    }, 60);
  }, []);
  useEffect(() => {
    if (!editor || editor.isDestroyed || !inline) return;
    editor.registerPlugin(inlineCommentPlugin());
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(inlineCommentKey); };
  }, [editor, inline]);
  useEffect(() => {
    if (!editor || editor.isDestroyed || !inline || editor.state.doc !== doc || !inlineCommentKey.get(editor.state)) return;
    const set = inlineCards(editor.state.doc, openInText(comments), reply);
    editor.view.dispatch(editor.state.tr.setMeta(inlineCommentKey, set).setMeta("addToHistory", false));
  }, [editor, doc, comments, inline, reply]);

  const close = useCallback(() => setActiveId(null), []);
  const active = comments.find((c) => c.id === activeId && !c.place.lost) ?? null;
  if (!editor || editor.isDestroyed || !active || !cardFits(width) || (watchRef.current?.ended() ?? false)) return null;

  const step = (by: 1 | -1) => {
    const open = openInText(comments);
    if (open.length === 0) return;
    const i = open.findIndex((c) => c.id === active.id);
    const next = open[i < 0 ? (by === 1 ? 0 : open.length - 1) : (i + by + open.length) % open.length]!;
    setActiveId(next.id);
    editor.chain().setTextSelection({ from: next.place.from, to: next.place.to }).scrollIntoView().run();
  };
  const resolve = async () => {
    if (busy || !editor.isEditable || !current()) return;
    setBusy(true);
    setUnexplained(null);
    try {
      const result = await port.setResolved(documentId, active.id, true);
      if (result.kind === "unexplained" && current()) setUnexplained(active.id);
      if (result.kind === "signedOut") {
        const panel = feed?.snapshot();
        if (panel?.key === key) panel.onSessionEnd();
        updates.current?.stop();
        clear();
        return;
      }
    } catch { /* the list read next says what holds */ }
    if (!current()) return;
    setBusy(false);
    const panel = feed?.snapshot();
    if (panel?.key === key) panel.refresh();
    else await updates.current?.refresh();
  };
  return <CommentCard comment={active} comments={comments} submitted={!editor.isEditable} busy={busy}
    unexplained={unexplained === active.id} onClose={close} onStep={step} onReply={() => reply(active.id)} onResolve={() => void resolve()} />;
}
