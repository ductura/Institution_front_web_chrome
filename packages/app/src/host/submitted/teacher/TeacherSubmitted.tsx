"use client";

import { saveTheme, themeOf } from "@ductura/ui";
import { createApi, goToSignIn } from "@/client/api";
import { readTeacherWorkReceiptPdf } from "@/client/teacher-submissions";
import { downloadBlob } from "@/components/editor/EarlierDraft";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { LiveTextDocument } from "@/components/teacher/comment-place";
import type { PlacedThread } from "@/components/teacher/TeacherComments";
import { effectiveStyle } from "../../editor/bibliography/student/styled-entries";
import { institutionStyleOf, type InstitutionStyleRead } from "../../editor/citation-styles/use-institution-style";
import { readTeacherSubmissionStyle } from "../../shared/submission-styles";
import { commentBankPort } from "../../teacher/comment-bank/port";
import type { Facts } from "../../teacher/n06/model";
import { readRound, readRounds, type Round } from "../../teacher/n06/submission-rounds";
import { pinReplay } from "../../teacher/n09/entry";
import { submissionsMessages } from "../../teacher/submissions/messages.hr";
import { WORK_TYPES, type Context } from "../../teacher/work/review/model";
import EngineText, { fillFrom } from "../EngineText";
import type { ReaderComment, ReaderData, ReaderVersion } from "../reader-model";
import type { Ports, ReaderKit } from "../reader";
import SubmittedView, { type SubmittedViewHandle } from "../SubmittedView";
import { textOf, workText } from "../work-text";
import { savePage, workPage } from "./files";
import { reviewData } from "./review-data";
import { teacherReview } from "./teacher-parts";
import styles from "./screen.module.css";

type Props = {
  readonly documentId: string; readonly assignmentId: string; readonly document: LiveTextDocument;
  readonly receipt: NonNullable<Facts["receipt"]>; readonly studentName: string | null; readonly context: Context | null;
  readonly placed: readonly PlacedThread[]; readonly workHref: string; readonly backHref: string;
  /** The works before and after this one in the assignment. */
  readonly previousHref: string | null; readonly nextHref: string | null;
};

const WHO = { teacher: "Nastavnik", student: "Student" } as const;

function commentsOf(placed: readonly PlacedThread[], text: ReadonlyMap<string, string>): ReaderComment[] {
  return placed.flatMap(({ thread, range }) => {
    const [first, ...rest] = thread.comments;
    if (!first) return [];
    return [{
      id: thread.id, resolved: thread.state === "resolved", body: first.body ?? "Komentar je obrisan.",
      anchor: range && { block: range.nodeId, start: range.start, end: range.end, quote: (text.get(range.nodeId) ?? "").slice(range.start, range.end) },
      ...(thread.anchor && thread.revision !== null && { origin: { block: thread.anchor.nodeId, revision: thread.revision } }),
      replies: rest.map((reply) => ({ who: WHO[reply.role], text: reply.body ?? "Odgovor je obrisan." })),
    }];
  });
}

/** The teacher's reading of a submitted work: the prototype's screen over the work, comments and review the page already holds. */
export default function TeacherSubmitted({ documentId, assignmentId, document: work, receipt, studentName, context, placed, workHref, backHref, previousHref, nextHref }: Props) {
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

  const latest = useRef({ structure, rounds, placed });
  latest.current = { structure, rounds, placed };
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
    onReceipt: () => {
      const say = (text: string) => frame.current?.message(text);
      if (saving.current) return;
      saving.current = true;
      void readTeacherWorkReceiptPdf(createApi(), documentId).then((got) => {
        saving.current = false;
        if (!frame.current) return;
        if (got.kind !== "ok") return say(got.kind === "session-expired" ? "Prijava je istekla. Prijavi se ponovno pa nastavi." : got.kind === "notFound" ? "Potvrda za ovaj rad nije pronađena." : "Potvrda se nije preuzela. Pokušaj ponovno.");
        downloadBlob(got.blob, got.filename); say("Potvrda je preuzeta.");
      });
    },
    onText: () => {
      const kit = frame.current;
      if (!kit) return;
      savePage(workPage(kit.data(), kit.whole()), "Rad", receipt.version); kit.message("Rad je preuzet.");
    },
  });
  const frame = useRef<ReaderKit | null>(null), saving = useRef(false);

  // The review lives as long as the reader that draws it; a letter still waiting for its pause is saved on leaving.
  const review = useRef<ReturnType<typeof teacherReview> | null>(null);
  const parts = useRef((kit: ReaderKit) => {
    frame.current = kit;
    const link = (href: string, icon: Parameters<ReaderKit["I"]>[0], name: string, sub: string) =>
      `<a href="${kit.esc(href)}" class="fr-navrow">${kit.I(icon, 21)}<span><b>${name}</b><small>${sub}</small></span></a>`;
    const mentor = (rest = "") => workHref + "?prikaz=mentorski" + rest;
    review.current = teacherReview(reviewData({ documentId, revision: receipt.version, submissionId: receipt.submissionId }), { nextHref, bank: commentBankPort, readVersion: readOlder, menuOptions: () => `<div class="fr-fine">Drugi prikazi</div>
 ${link(mentor(), "MessagesSquare", "Mentorski prikaz", "Razgovori i dorade uz rad")}
 ${link(mentor("&alat=kriteriji"), "BookCheck", "Kriteriji i ocjena", "Radna ocjena i alati pregleda")}
 ${link(workHref + "/predaja", "FileCheck2", "Predaja i dorada", "Izjava uz rad i vraćanje na doradu")}
 ${link(pinReplay(workHref + "/reprodukcija", receipt.version), "CirclePlay", "Reprodukcija", "Odvojeni prikaz nastanka teksta")}
 ${link(workHref + "/sazetak", "FileText", "Sažetak procesa", "Kako je rad nastajao")}
 ${link(workHref + "/konzultacije", "CalendarDays", "Konzultacije", "Zapisnici s ovim studentom")}
 ${link(workHref + "?studio=1", "LayoutGrid", "Studio", "Svi alati nastavničkog editora")}
 <div class="fr-fine">Drugi radovi</div>
 ${previousHref ? link(previousHref, "ArrowLeft", "Prethodni rad", "Isti zadatak") : ""}
 ${nextHref ? link(nextHref, "ArrowRight", "Sljedeći rad", "Isti zadatak") : ""}
 ${link(backHref, "BookOpen", "Moji kolegiji", "Izlaz iz pregleda rada")}` });
    return {
      ...review.current.parts(kit),
      commentTools: (c: ReaderComment) => {
        const number = latest.current.placed.find(({ thread }) => thread.id === c.id)?.thread.number;
        return number === undefined ? "" : `<a class="fr-link" href="${kit.esc(mentor("&komentar=" + number))}">${kit.I("MessagesSquare", 15)} Razgovor</a>`;
      },
    };
  });
  useEffect(() => () => { frame.current = null; void review.current?.close(); }, []);

  // The style is bound to the submission, never to its round; the page changes to another submission without a new mount.
  const { submissionId } = receipt;
  const [style, setStyle] = useState<{ readonly of: string | undefined; readonly read: InstitutionStyleRead } | null>(null);
  useEffect(() => {
    let live = true;
    const show = (read: InstitutionStyleRead) => {
      setStyle({ of: submissionId, read });
      if (read.kind === "error") frame.current?.message(submissionsMessages.styleFailed, true);
    };
    if (submissionId === undefined) { show({ kind: "error" }); return; }
    void readTeacherSubmissionStyle(createApi(), documentId, submissionId).then((read) => {
      if (!live) return;
      if (read.kind === "signedOut") { goToSignIn(window.location.pathname); return; }
      const known = read.kind === "ready" ? institutionStyleOf(read.citationStyle) : null;
      // A style this app does not know is a failed read, as in the earlier rounds.
      show(known === null || known.kind === "fallback" ? { kind: "error" } : known);
    });
    return () => { live = false; };
  }, [documentId, submissionId]);
  const read = style !== null && style.of === submissionId ? style.read : null;
  const citationStyle = useMemo(() => effectiveStyle(read ?? { kind: "loading" }), [read]);

  const drawn = useCallback(() => view.current?.redraw(), []);

  return <div className={styles.screen}>
    <SubmittedView ref={view} data={data} ports={ports.current} parts={parts.current} />
    <EngineText document={work} citationStyle={citationStyle} host={engine} onDrawn={drawn} />
  </div>;
}
