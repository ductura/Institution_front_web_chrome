"use client";

import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";

import type { ListOutcome } from "@/client/comments";
import type { SessionMark } from "@/client/session-marks";
import { useLiveView } from "@/components/teacher/LiveText";
import { formatDateTimeHr } from "@/lib/i18n/hr";
import { outlineOf } from "../../../../n06/outline-model";
import { loadVersions, submittedVersions, type N11Port } from "../../../../n11/model";
import { textBlocksOfDocument } from "../../../../provenance/marked-text";
import { Margina, MarginParagraph, useMargina, type MarginBlock, type MarginComment } from "../margina";
import { Glyph } from "./icons";
import styles from "./okvir.module.css";
import { chaptersOf, type Chapter } from "./model";
import { okvirMessages as t } from "./messages.hr";
import OkvirShell, { type OtherView, type SentVersion, type Submission } from "./OkvirShell";
import { ReadingTools, ReviewHost } from "./PredanoTools";
import type { OkvirSlots } from "./slots";

/** The paragraphs of the chapters in the shape the margin works on. */
export function marginBlocks(chapters: readonly Chapter[]): readonly MarginBlock[] {
  return chapters.flatMap((c) => {
    const real = c.paragraphs.filter((p) => !c.sub.some((s) => s.id === p.id));
    return real.map((p, i) => ({ id: p.id, text: p.text, chapter: c.title, position: i + 1, section: c.index }));
  });
}

/** The pencil at the end of a chapter title: a note on the chapter's first paragraph. Drawn only where the margin can write. */
function ChapterPencil({ chapter }: { chapter: Chapter }) {
  const margin = useMargina();
  const first = chapter.paragraphs.find((p) => !chapter.sub.some((s) => s.id === p.id));
  if (margin === null || !margin.canWrite || first === undefined) return null;
  const label = t.chapterNote(chapter.title);
  return <button type="button" className={styles.iconBtn} aria-label={label} title={label} onClick={() => margin.openBlock(first.id)}><Glyph name="SquarePen" size={18} /></button>;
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
export default function PredanoOkvir({ documentId, session, version, submission, versions: given, port, slots, changes, onOtherView, liveHref, listHref, readComments }: {
  documentId: string; session: SessionMark | null; version: number | null; submission: Submission; versions?: readonly SentVersion[];
  /** The N-11 port: with it the card in the right column lists the versions that were really sent. */
  port?: N11Port;
  slots?: OkvirSlots; changes?: ReactNode; onOtherView: (id: OtherView) => void; liveHref: string;
  /** Where the logo and "Predani rad" at the top left lead (the list of courses). */
  listHref?: string;
  /** The conversation threads of the work (the review's own read); absent: the margin shows no comments. */
  readComments?: (documentId: string) => Promise<ListOutcome>;
}) {
  // The shell is the whole surface beside the side rail: while it is open the page column gives up its width limit
  // and top padding (page tokens on the document root, restored on leaving), as the package reader has no page frame.
  useLayoutEffect(() => {
    const style = document.documentElement.style;
    const before = [style.getPropertyValue("--main-w"), style.getPropertyValue("--main-pad-top")];
    style.setProperty("--main-w", "none");
    style.setProperty("--main-pad-top", "0px");
    document.documentElement.setAttribute("data-okvir-open", "");
    // The shell fills the rest of the screen: whatever the host puts above it (the phone's top bar) is taken off its height.
    const measure = () => {
      const el = document.querySelector("[data-okvir]");
      if (!el) return;
      const top = Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY));
      style.setProperty("--okvir-offset", `${top}px`);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("resize", measure);
      style.removeProperty("--okvir-offset");
      before[0] ? style.setProperty("--main-w", before[0]) : style.removeProperty("--main-w");
      before[1] ? style.setProperty("--main-pad-top", before[1]) : style.removeProperty("--main-pad-top");
      document.documentElement.removeAttribute("data-okvir-open");
    };
  }, []);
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
  const [loaded, setLoaded] = useState<readonly SentVersion[] | undefined>(undefined);
  useEffect(() => {
    if (!port) return;
    let live = true;
    void loadVersions(port, documentId).then((next) => {
      if (!live || next.kind !== "ready") return;
      // Oldest first, the last three as in the package; the short date has no year.
      const rows = [...submittedVersions(next.versions)].reverse().slice(-3);
      setLoaded(rows.map((v) => ({
        n: v.revision,
        // The package shows the short form "17. 11."; the full date stays in the title and the label.
        at: new Date(v.savedMinute).toLocaleDateString("hr-HR", { day: "numeric", month: "numeric", timeZone: "Europe/Zagreb" }),
        full: formatDateTimeHr(v.savedMinute).split(" u ")[0]!,
      })));
    });
    return () => { live = false; };
  }, [port, documentId]);
  const versions = given ?? loaded;
  const blocks = useMemo(() => marginBlocks(chapters), [chapters]);
  const comments = useMemo(() => marginComments(read, version ?? 0), [read, version]);
  const merged: OkvirSlots = useMemo(() => ({
    wrap: (children, context) => {
      const at = context.currentParagraph === null ? undefined : blocks.find((b) => b.id === context.currentParagraph)?.section;
      return <Margina version={version ?? 0} blocks={blocks} notes={[]} comments={comments} activeSection={at}>{children}</Margina>;
    },
    paragraph: (p, at) => <MarginParagraph block={{ id: p.id, text: p.text, chapter: at.chapter, position: at.position, section: at.section }} />,
    chapterNote: (chapter) => <ChapterPencil chapter={chapter} />,
    commentCount: comments.filter((c) => !c.resolved).length,
    tools: (context) => <ReadingTools context={context} />,
    review: { open: (context, close) => <ReviewHost context={context} student={submission.student} title={submission.title} close={close} /> },
    ...slots,
  }), [blocks, comments, version, slots, submission.student, submission.title]);
  const unavailable = view.connection === "signedOut" || view.connection === "notFound";
  const state = view.document !== null ? "ready" : view.empty ? "none" : unavailable ? "unavailable" : "loading";
  return <OkvirShell {...{ documentId, version, chapters, state, submission, versions, slots: merged, changes, onOtherView, liveHref, listHref }} />;
}
