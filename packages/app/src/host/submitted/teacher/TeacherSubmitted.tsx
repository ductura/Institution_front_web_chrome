"use client";

import { saveTheme, themeOf } from "@ductura/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { LiveTextDocument } from "@/components/teacher/comment-place";
import type { PlacedThread } from "@/components/teacher/TeacherComments";
import type { Facts } from "../../teacher/n06/model";
import { readRound, readRounds, type Round } from "../../teacher/n06/submission-rounds";
import { WORK_TYPES, type Context } from "../../teacher/work/review/model";
import EngineText, { fillFrom } from "../EngineText";
import type { ReaderComment, ReaderData, ReaderVersion } from "../reader-model";
import type { Ports, ReaderKit } from "../reader";
import SubmittedView, { type SubmittedViewHandle } from "../SubmittedView";
import { textOf, workText } from "../work-text";
import { reviewData } from "./review-data";
import { teacherReview } from "./teacher-parts";
import styles from "./screen.module.css";

type Props = {
  readonly documentId: string; readonly assignmentId: string; readonly document: LiveTextDocument;
  readonly receipt: NonNullable<Facts["receipt"]>; readonly studentName: string | null; readonly context: Context | null;
  readonly placed: readonly PlacedThread[]; readonly workHref: string; readonly backHref: string;
};

const WHO = { teacher: "Nastavnik", student: "Student" } as const;

function commentsOf(placed: readonly PlacedThread[], text: ReadonlyMap<string, string>): ReaderComment[] {
  return placed.flatMap(({ thread, range }) => {
    const [first, ...rest] = thread.comments;
    if (!first) return [];
    return [{
      id: thread.id, resolved: thread.state === "resolved", body: first.body ?? "Komentar je obrisan.",
      anchor: range && { block: range.nodeId, start: range.start, end: range.end, quote: (text.get(range.nodeId) ?? "").slice(range.start, range.end) },
      replies: rest.map((reply) => ({ who: WHO[reply.role], text: reply.body ?? "Odgovor je obrisan." })),
    }];
  });
}

/** The teacher's reading of a submitted work: the prototype's screen over the work, comments and review the page already holds. */
export default function TeacherSubmitted({ documentId, assignmentId, document: work, receipt, studentName, context, placed, workHref, backHref }: Props) {
  const view = useRef<SubmittedViewHandle>(null);
  const engine = useRef<HTMLDivElement>(null);
  const [rounds, setRounds] = useState<readonly Round[]>([]);
  const [older, setOlder] = useState<ReadonlyMap<number, ReaderVersion["text"] | "failed">>(new Map());
  const asked = useRef(new Set<number>());
  const structure = useMemo(() => workText(work), [work]);

  useEffect(() => {
    let live = true;
    void readRounds(documentId, assignmentId).then((read) => { if (live && read.kind === "ready") setRounds(read.data); });
    return () => { live = false; };
  }, [documentId, assignmentId]);

  const data = useMemo<ReaderData>(() => ({
    title: context?.title ?? "Predani rad", workType: context ? WORK_TYPES[context.workType] : "Rad", student: studentName ?? "Student",
    teacher: null, institution: context?.course ?? null, receiptId: receipt.submissionId ?? null, revision: receipt.version,
    versions: [
      ...rounds.filter((round) => round.readable && round.revision < receipt.version).sort((a, b) => a.revision - b.revision).map((round) => {
        const text = older.get(round.revision);
        return { revision: round.revision, at: round.at, text: text === "failed" ? null : text ?? null, failed: text === "failed" };
      }),
      { revision: receipt.version, at: receipt.submittedAt, text: structure.text },
    ],
    chapters: structure.chapters, comments: commentsOf(placed, structure.text),
    railLabel: "Nastavnički pregled", railTitle: "Moj pregled",
  }), [context, studentName, receipt, rounds, older, structure, placed]);

  const latest = useRef({ structure, rounds });
  latest.current = { structure, rounds };
  const readOlder = (revision: number) => {
    const round = latest.current.rounds.find((item) => item.readable && item.revision === revision);
    if (!round || asked.current.has(revision)) return;
    asked.current.add(revision);
    void readRound(documentId, round).then((read) => {
      let text: ReaderVersion["text"] | "failed" = "failed";
      try { if (read.kind === "ready") text = textOf(JSON.parse(read.data) as LiveTextDocument); } catch { /* an unreadable version is said to be unread */ }
      setOlder((now) => new Map(now).set(revision, text));
    });
  };
  const ports = useRef<Ports>({
    fill: (holder, id) => fillFrom(engine.current, holder, id, latest.current.structure.look.get(id), latest.current.structure.text.get(id) ?? ""),
    tag: (id) => latest.current.structure.look.get(id)?.tag ?? "p",
    theme: {
      get: () => themeOf(document.documentElement.dataset.theme ?? null),
      set: (next) => {
        document.documentElement.dataset.theme = next;
        try { saveTheme(window.localStorage, next); } catch { /* The page can still change with storage disabled. */ }
      },
    },
    onVersion: readOlder,
  });

  // The review lives as long as the reader that draws it; a letter still waiting for its pause is saved on leaving.
  const review = useRef<ReturnType<typeof teacherReview> | null>(null);
  const parts = useRef((kit: ReaderKit) => {
    const link = (href: string, icon: Parameters<ReaderKit["I"]>[0], name: string, sub: string) =>
      `<a href="${kit.esc(href)}" class="fr-navrow">${kit.I(icon, 21)}<span><b>${name}</b><small>${sub}</small></span></a>`;
    review.current = teacherReview(reviewData({ documentId, revision: receipt.version, submissionId: receipt.submissionId }), () => `<div class="fr-fine">Drugi prikazi</div>
 ${link(workHref + "?prikaz=mentorski", "MessagesSquare", "Mentorski prikaz", "Razgovori i dorade uz rad")}
 ${link(workHref + "/predaja", "FileCheck2", "Potvrda predaje", "Datum, oznaka i podaci o radu")}
 ${link(workHref + "/reprodukcija", "CirclePlay", "Reprodukcija", "Odvojeni prikaz nastanka teksta")}
 ${link(backHref, "BookOpen", "Moji kolegiji", "Izlaz iz pregleda rada")}`);
    return review.current.parts(kit);
  });
  useEffect(() => () => { void review.current?.close(); }, []);
  const drawn = useCallback(() => view.current?.redraw(), []);

  return <div className={styles.screen}>
    <SubmittedView ref={view} data={data} ports={ports.current} parts={parts.current} />
    <EngineText document={work} host={engine} onDrawn={drawn} />
  </div>;
}
