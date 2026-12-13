"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";

import type { ListOutcome } from "@/client/comments";
import type { SessionMark } from "@/client/session-marks";
import { useLiveView } from "@/components/teacher/LiveText";
import { outlineOf } from "../../../../n06/outline-model";
import { textBlocksOfDocument } from "../../../../provenance/marked-text";
import { Margina, MarginParagraph, type MarginBlock, type MarginComment } from "../margina";
import { chaptersOf, type Chapter } from "./model";
import { okvirMessages as t } from "./messages.hr";
import OkvirShell, { type OtherView, type SentVersion, type Submission } from "./OkvirShell";
import type { OkvirSlots } from "./slots";

/** The paragraphs of the chapters in the shape the margin works on. */
export function marginBlocks(chapters: readonly Chapter[]): readonly MarginBlock[] {
  return chapters.flatMap((c) => {
    const real = c.paragraphs.filter((p) => !c.sub.some((s) => s.id === p.id));
    return real.map((p, i) => ({ id: p.id, text: p.text, chapter: c.title, position: i + 1, section: c.index }));
  });
}

/** The student's threads as the margin shows them: the thread is "resolved" when its state is. Threads without a valid place are not placed. */
export function marginComments(read: ListOutcome | null, version: number): readonly MarginComment[] {
  if (read === null || read.kind !== "ok") return [];
  return read.threads.flatMap((th) => {
    if (th.anchor === null) return [];
    const [first, ...rest] = th.comments;
    return [{
      id: th.id, block: th.anchor.nodeId as string, version, start: th.anchor.startHint, end: th.anchor.endHint, quote: th.anchor.quote,
      resolved: th.state === "resolved", body: first?.body ?? "",
      replies: rest.filter((c) => c.body !== null).map((c) => ({ role: c.role, text: c.body as string })),
    }];
  });
}

/**
 * The submitted work in its shell: reads the submitted text through the same live reader the work page uses (the
 * server sends the submitted bytes, never a later draft), cuts it into chapters and hands it to the shell. The margin
 * (P1) wraps the reading column; its writing is not wired (no server route yet), so it only reads.
 */
export default function PredanoOkvir({ documentId, session, version, submission, versions, slots, changes, onOtherView, liveHref, readComments }: {
  documentId: string; session: SessionMark | null; version: number | null; submission: Submission; versions?: readonly SentVersion[];
  slots?: OkvirSlots; changes?: ReactNode; onOtherView: (id: OtherView) => void; liveHref: string;
  /** The conversation threads of the work (the review's own read); absent: the margin shows no comments. */
  readComments?: (documentId: string) => Promise<ListOutcome>;
}) {
  const { view } = useLiveView(documentId, session);
  const chapters = useMemo(() => {
    if (view.document === null) return [];
    return chaptersOf(textBlocksOfDocument(view.document) ?? [], outlineOf(view.document), t.lead);
  }, [view.document]);
  const [read, setRead] = useState<ListOutcome | null>(null);
  useEffect(() => {
    let live = true;
    setRead(null);
    if (readComments) void readComments(documentId).then((next) => { if (live) setRead(next); });
    return () => { live = false; };
  }, [readComments, documentId]);
  const blocks = useMemo(() => marginBlocks(chapters), [chapters]);
  const comments = useMemo(() => marginComments(read, version ?? 0), [read, version]);
  const merged: OkvirSlots = useMemo(() => ({
    wrap: (children, context) => {
      const at = context.currentParagraph === null ? undefined : blocks.find((b) => b.id === context.currentParagraph)?.section;
      return <Margina version={version ?? 0} blocks={blocks} notes={[]} comments={comments} activeSection={at}>{children}</Margina>;
    },
    paragraph: (p, at) => <MarginParagraph block={{ id: p.id, text: p.text, chapter: at.chapter, position: at.position, section: at.section }} />,
    ...slots,
  }), [blocks, comments, version, slots]);
  const unavailable = view.connection === "signedOut" || view.connection === "notFound";
  const state = view.document !== null ? "ready" : view.empty ? "none" : unavailable ? "unavailable" : "loading";
  return <OkvirShell {...{ documentId, version, chapters, state, submission, versions, slots: merged, changes, onOtherView, liveHref }} />;
}
