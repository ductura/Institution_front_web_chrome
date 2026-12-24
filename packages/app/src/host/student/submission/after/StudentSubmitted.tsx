"use client";

// The student's submitted work. The screen is the accepted prototype's (host/submitted) with the student's parts of it;
// this component gives it the data, the text from our engine and the actions.
import { Dialog } from "@ductura/ui";
import type { Editor } from "@tiptap/core";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { createApi } from "@/client/api";
import { replyComment, type ReplyOutcome } from "@/client/comments";
import { downloadBlob } from "@/components/editor/EarlierDraft";
import { saveTheme } from "@/components/shell/theme";
import { setSheetTheme, useSheetTheme } from "@/components/shell/useSheetTheme";

import { downloadPlainText, plainTextFileName, workToPlainText } from "../../../editor/ogl-alati/plain-text";
import type { CountNode } from "../../../editor/ogl-alati/word-count";
import { engineSheet, type EngineSheet } from "../../../submitted/engine-sheet";
import type { Ports, ReaderKit } from "../../../submitted/reader";
import SubmittedView from "../../../submitted/SubmittedView";
import { submissionStyleHr } from "../../../shared/submission-style/messages.hr";
import { LoadingCard } from "../../work/frame";
import { receiptPdf } from "../receipt/pdf";
import { readSubmittedBlocks, SubmittedWork, type StyleOutcome } from "../SubmittedWork";
import type { SubmittedBlock } from "../submitted-text";
import styles from "./beside.module.css";
import { readerDataOf, studentScreenOf, type Byline, type Texts } from "./data";
import { readAfterSubmission, type AfterSubmission } from "./read";
import { studentParts } from "./student-parts";

/** Why a reply did not go out; the typed text stays in the field. */
const REFUSED: Record<Exclude<ReplyOutcome, "ok">, string> = {
  signedOut: "Prijava je istekla. Kopiraj odgovor pa se ponovno prijavi.",
  forbidden: "Na ovaj komentar ne možeš odgovoriti.",
  conflict: "Komentar je u međuvremenu riješen. Odgovor nije poslan.",
  invalid: "Odgovor nije poslan. Provjeri tekst.",
  // No answer: the server may have kept it, so it must not say that nothing was sent.
  unavailable: "Nije potvrđeno da je odgovor poslan. Osvježi komentare prije ponovnog slanja.",
};

export type StudentSubmittedProps = {
  readonly assignmentId: string;
  readonly work: AfterSubmission;
  readonly title: string;
  readonly byline: Byline;
  readonly replayHref: string | null;
  readonly onSignedOut: () => void;
  readonly onContinue: () => void;
  readonly worksHref: string;
  /** Shown in the window "Uz predaju"; read only once it opens. */
  readonly more: ReactNode;
};

export default function StudentSubmitted(props: StudentSubmittedProps) {
  const { assignmentId, title, byline, replayHref } = props;
  const [work, setWork] = useState(props.work);
  const [texts, setTexts] = useState<Texts>(new Map());
  const [sheet, setSheet] = useState<EngineSheet | null>(null);
  const paper = useSheetTheme();
  const source = useRef<HTMLDivElement>(null);
  const editor = useRef<Editor | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const { submitted } = work;
  const keep = useCallback((revision: number, blocks: readonly SubmittedBlock[] | null) => {
    if (alive.current) setTexts((old) => new Map(old).set(revision, blocks));
  }, []);
  const onBlocks = useCallback((blocks: readonly SubmittedBlock[] | null) => keep(submitted.revision, blocks), [keep, submitted.revision]);
  const onEditor = useCallback((next: Editor | null) => { editor.current = next; }, []);

  // The engine adds the citations and the literature after the text, so the paper is taken again once it settles.
  useEffect(() => {
    const host = source.current!;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const take = () => { clearTimeout(timer); timer = setTimeout(() => setSheet(engineSheet(host)), 60); };
    const watch = new MutationObserver(take);
    watch.observe(host, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["data-cite-label", "src"] });
    take();
    return () => { clearTimeout(timer); watch.disconnect(); };
  }, []);

  const data = useMemo(() => readerDataOf(work, texts, sheet?.order ?? [], { title, byline }), [work, texts, sheet, title, byline]);
  const screen = useMemo(() => studentScreenOf(work, data, replayHref), [work, data, replayHref]);
  const now = useRef({ props, work, screen, sheet, texts });
  now.current = { props, work, screen, sheet, texts };

  // D-332: without the style of this submission the citations stand in the default one, and the screen says so.
  const frame = useRef<ReaderKit | null>(null);
  const styleFailed = useRef(false);
  const onStyle = useCallback((outcome: StyleOutcome) => {
    if (outcome === "signedOut") return now.current.props.onSignedOut();
    if (outcome === "failed") frame.current?.message(submissionStyleHr.failed, true);
    else if (styleFailed.current) frame.current?.message("");
    styleFailed.current = outcome === "failed";
  }, []);
  // The style can be answered before the text, when there is no screen yet to say it on.
  const viewKey = texts.has(submitted.revision) ? `${submitted.submissionId} ${work.standing}` : null;
  useEffect(() => {
    if (viewKey === null) return;
    if (styleFailed.current) frame.current?.message(submissionStyleHr.failed, true);
    return () => { frame.current = null; };
  }, [viewKey]);

  const [attempt, setAttempt] = useState(0);
  const refresh = async () => {
    if (now.current.screen.unread.text) setAttempt((n) => n + 1);
    const read = await readAfterSubmission(assignmentId, {}, now.current.work.submitted).catch(() => null);
    if (!alive.current) return;
    if (read?.kind === "ready") setWork(read.work);
    else if (read?.kind === "signedOut") now.current.props.onSignedOut();
  };
  const loading = useRef(new Set<number>());
  const [place, setPlace] = useState<HTMLElement | null>(null);
  const ports: Ports = {
    onReceiptShown: setPlace,
    fill: (paragraph, id) => {
      const drawn = now.current.sheet;
      if (drawn) return drawn.fill(paragraph, id);
      const block = now.current.texts.get(now.current.work.submitted.revision)?.find((b) => b.id === id);
      paragraph.textContent = block?.runs.map((run) => run.text).join("") ?? "";
    },
    look: { paper },
    onLook: (look) => setSheetTheme(look.paper),
    theme: {
      get: () => (document.documentElement.dataset.theme === "light" ? "light" : "dark"),
      set: (theme) => {
        document.documentElement.dataset.theme = theme;
        try { saveTheme(window.localStorage, theme); } catch { /* The choice lasts this visit. */ }
      },
    },
    onVersion: (revision) => {
      const version = now.current.work.versions.find((v) => v.revision === revision);
      if (!version || loading.current.has(revision)) return;
      loading.current.add(revision);
      void readSubmittedBlocks(version.documentId, revision).then((blocks) => {
        loading.current.delete(revision);
        keep(revision, blocks);
      });
    },
    onText: () => {
      const content = editor.current?.getJSON().content;
      if (content) downloadPlainText(workToPlainText(content as CountNode[]), plainTextFileName(title));
    },
    onReceipt: () => void receiptPdf(createApi(), assignmentId).then((pdf) => {
      if (pdf.kind === "ok") downloadBlob(pdf.blob, pdf.filename);
      else if (pdf.kind === "signedOut") now.current.props.onSignedOut();
      else setNotice("Potvrdu trenutačno nije moguće preuzeti. Pokušaj ponovno.");
    }),
  };
  const [notice, setNotice] = useState("");
  const [more, setMore] = useState(false);
  const parts = studentParts({
    screen: () => now.current.screen,
    refresh: () => void refresh(),
    reply: async (thread, text) => {
      const outcome = await replyComment(thread, text, () => alive.current).catch(() => "unavailable" as const);
      if (outcome !== "ok") return REFUSED[outcome];
      await refresh();
      return null;
    },
    saveConclusion: () => {
      const { conclusion } = now.current.screen;
      if (conclusion) downloadPlainText(`${title}\n${conclusion.at}\n\n${conclusion.body}`, plainTextFileName(`Osvrt ${title}`));
    },
    openEditor: () => now.current.props.onContinue(),
    openMore: () => setMore(true),
    worksHref: props.worksHref,
  });

  return (
    <>
      <div ref={source} hidden>
        <SubmittedWork key={attempt} documentId={submitted.documentId} revision={submitted.revision} assignmentId={assignmentId} submissionId={submitted.submissionId}
          showToolbar={false} onEditor={onEditor} onBlocks={onBlocks} onStyle={onStyle} />
      </div>
      {viewKey !== null ? <SubmittedView key={viewKey} data={data} ports={ports} parts={(kit) => { frame.current = kit; return parts(kit); }} /> : <LoadingCard />}
      {place && createPortal(<button type="button" className={"fr-option " + styles.open} onClick={() => setMore(true)}>Povlačenje, prilozi, ocjena i upute</button>, place)}
      <Dialog open={more} onClose={() => setMore(false)} title="Uz predaju" wide sheet>{more ? <div className={styles.beside}>{props.more}</div> : null}</Dialog>
      <Dialog open={notice !== ""} onClose={() => setNotice("")} title="Potvrda predaje"><p role="alert">{notice}</p></Dialog>
    </>
  );
}
