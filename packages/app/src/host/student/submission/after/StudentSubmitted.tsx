"use client";

// The student's submitted work. The screen is the accepted prototype's (host/submitted) with the student's parts of it;
// this component gives it the data, the text from our engine and the actions.
import { Dialog } from "@ductura/ui";
import type { Editor } from "@tiptap/core";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { createApi } from "@/client/api";
import { replyComment, type ReplyOutcome } from "@/client/comments";
import { downloadBlob } from "@/components/editor/EarlierDraft";
import { saveTheme } from "@/components/shell/theme";
import { setSheetTheme, useSheetTheme } from "@/components/shell/useSheetTheme";

import { markEditorLook } from "../../../editor/shell/shell-model";
import { downloadPlainText, plainTextFileName, workToPlainText } from "../../../editor/ogl-alati/plain-text";
import type { CountNode } from "../../../editor/ogl-alati/word-count";
import { engineSheet, type EngineSheet } from "../../../submitted/engine-sheet";
import type { Ports, ReaderKit } from "../../../submitted/reader";
import SubmittedView from "../../../submitted/SubmittedView";
import { commentReplayLink, commentReturn, pinReplay } from "../../../shared/replay-entry/entry";
import { recordStateText, useRecordState } from "../../../shared/record-state/record-state";
import { submissionStyleHr } from "../../../shared/submission-style/messages.hr";
import { LoadingCard } from "../../work/frame";
import { PUBLISHED_QUERY, PUBLISHED_TITLE } from "../../rubric/published";
import { receiptPdf } from "../receipt/pdf";
import { readSubmittedBlocks, SubmittedWork, type StyleOutcome } from "../SubmittedWork";
import type { SubmittedBlock } from "../submitted-text";
import styles from "./beside.module.css";
import { RecoveredDraft, type DraftOwner } from "./RecoveredDraft";
import { readerDataOf, studentScreenOf, type Byline, type Texts } from "./data";
import { paragraphFor, readPlace, savePlace } from "./place";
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
  readonly localDraft?: Promise<DraftOwner | null>;
  readonly byline: Byline;
  readonly replayHref: string | null;
  readonly onSignedOut: () => void;
  readonly onContinue: () => void;
  readonly worksHref: string;
  /** The published grade and its explanation; read only once its window opens. */
  readonly published: ReactNode;
  /** Shown in the window "Uz predaju"; read only once it opens. */
  readonly more: ReactNode;
};

/** The windows here are the editor's sheets (Dialog `sheet`): their frame holds only under its look, so the page has it while one is open. */
function EditorSheetLook() {
  useLayoutEffect(() => markEditorLook(document.documentElement), []);
  return null;
}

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
  /** Told once the text that is being read again has come, or has failed again. */
  const textRead = useRef<((read: boolean) => void) | null>(null);
  const onBlocks = useCallback((blocks: readonly SubmittedBlock[] | null) => {
    keep(submitted.revision, blocks);
    textRead.current?.(blocks !== null);
    textRead.current = null;
  }, [keep, submitted.revision]);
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

  const [styleFailed, setStyleFailed] = useState(false);
  /** Undefined until it is read; the frame then does not offer the bookmark. */
  const [mark, setMark] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    setMark(undefined);
    void readPlace(submitted.documentId).then((next) => { if (live) setMark(next); });
    return () => { live = false; };
  }, [submitted.documentId]);
  // R-203: a break in the record is told here too, where the student looks after submitting.
  const recordState = recordStateText(useRecordState(submitted.documentId));
  const data = useMemo(() => ({
    ...readerDataOf(work, texts, sheet?.order ?? [], { title, byline }),
    notice: [recordState, styleFailed ? submissionStyleHr.failed : null].filter(Boolean).join(" ") || null,
    ...(mark === undefined ? {} : { place: mark }),
  }), [work, texts, sheet, title, byline, styleFailed, recordState, mark]);
  const screen = useMemo(() => studentScreenOf(work, data, replayHref), [work, data, replayHref]);
  const now = useRef({ props, work, screen, sheet, texts });
  now.current = { props, work, screen, sheet, texts };

  // D-332: without the style of this submission the citations stand in the default one, and the screen says so.
  const onStyle = useCallback((outcome: StyleOutcome) => {
    if (outcome === "signedOut") now.current.props.onSignedOut();
    else setStyleFailed(outcome === "failed");
  }, []);
  const viewKey = texts.has(submitted.revision) ? `${submitted.submissionId} ${work.standing} ${work.published?.publishedAt ?? ""}` : null;

  const [attempt, setAttempt] = useState(0);
  /** True when nothing is missing any more. */
  const reload = async (): Promise<boolean> => {
    const read = await readAfterSubmission(assignmentId, {}, now.current.work.submitted).catch(() => null);
    if (!alive.current) return true;
    if (read?.kind === "ready") { setWork(read.work); return read.work.unread.length === 0; }
    if (read?.kind !== "signedOut") return false;
    now.current.props.onSignedOut();
    return true;
  };
  /** The notice line of the frame on screen; another state of the work starts a new frame. */
  const say = useRef<ReaderKit["message"] | null>(null);
  const [failures, setFailures] = useState(0);
  useEffect(() => { if (failures > 0) say.current?.("Ni ovaj put nije sve učitano. Pokušaj ponovno malo kasnije.", true); }, [failures]);
  const retrying = useRef(false);
  const refresh = async () => {
    if (retrying.current) return;
    retrying.current = true;
    say.current?.("");
    let text: Promise<boolean> | true = true;
    if (now.current.screen.unread.text) {
      text = new Promise<boolean>((resolve) => { textRead.current = resolve; });
      setAttempt((n) => n + 1);
    }
    const read = await Promise.all([reload(), text]);
    retrying.current = false;
    if (alive.current && !read.every(Boolean)) setFailures((n) => n + 1);
  };
  const loading = useRef(new Set<number>());
  const [place, setPlace] = useState<HTMLElement | null>(null);
  const ports: Ports = {
    replayPath: replayHref?.split("?")[0],
    onReceiptShown: setPlace,
    fill: (paragraph, id) => {
      const drawn = now.current.sheet;
      if (drawn) return drawn.fill(paragraph, id);
      const block = now.current.texts.get(now.current.work.submitted.revision)?.find((b) => b.id === id);
      paragraph.textContent = block?.runs.map((run) => run.text).join("") ?? "";
    },
    tag: (id) => now.current.sheet?.tag(id) ?? "p",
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
    onPlace: async (block) => {
      const next = block === null ? null : paragraphFor(block, now.current.sheet?.order ?? []);
      const kept = await savePlace(now.current.work.submitted.documentId, next);
      if (kept && alive.current) setMark(next);
      return kept;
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
  // The list of works leads here with the grade already asked for.
  const [graded, setGraded] = useState(() => props.work.published !== null && new URLSearchParams(window.location.search).has(PUBLISHED_QUERY));
  const own = studentParts({
    screen: () => now.current.screen,
    refresh: () => void refresh(),
    reply: async (thread, text) => {
      const outcome = await replyComment(thread, text, () => alive.current).catch(() => "unavailable" as const);
      if (outcome !== "ok") return REFUSED[outcome];
      await reload();
      return null;
    },
    saveConclusion: () => {
      const { conclusion } = now.current.screen;
      if (conclusion) downloadPlainText(`${title}\n${conclusion.at}\n\n${conclusion.body}`, plainTextFileName(`Osvrt ${title}`));
    },
    openEditor: () => now.current.props.onContinue(),
    replayOf: (thread, block) => {
      const page = now.current.props.replayHref?.split("?")[0];
      const link = page ? commentReplayLink(page, block, thread) : null;
      return link && pinReplay(link, now.current.work.submitted.revision);
    },
    openMore: () => setMore(true),
    openPublished: () => setGraded(true),
    worksHref: props.worksHref,
  });
  /** Opens a comment again after its replay; the address only names it, the comment itself comes from this read. */
  const comeBack = useRef<((thread: string, block: string) => void) | null>(null);
  const parts = (kit: ReaderKit) => {
    say.current = kit.message;
    const mine = own(kit);
    comeBack.current = (thread, block) => {
      const anchor = kit.data().comments.find((c) => c.id === thread)?.anchor;
      if (!anchor || anchor.block !== block || !kit.validAnchor(anchor)) return;
      kit.locateAnchor(anchor);
      mine.atBlock?.(block);
      kit.popup.querySelector<HTMLElement>(`[data-kom="${CSS.escape(thread)}"] a`)?.focus();
    };
    return mine;
  };
  const cameBack = useRef(false);
  useEffect(() => {
    if (viewKey === null || cameBack.current) return;
    // After this commit: the frame can start twice in it (StrictMode), and the first one closes its dialog when it goes.
    const timer = setTimeout(() => {
      cameBack.current = true;
      const note = commentReturn(window.location.search);
      if (note) comeBack.current?.(note.thread, note.paragraph);
    });
    return () => clearTimeout(timer);
  }, [viewKey]);

  return (
    <>
      <div ref={source} hidden>
        <SubmittedWork key={attempt} documentId={submitted.documentId} revision={submitted.revision} assignmentId={assignmentId} submissionId={submitted.submissionId}
          showToolbar={false} onEditor={onEditor} onBlocks={onBlocks} onStyle={onStyle} />
      </div>
      {props.localDraft !== undefined && (
        <RecoveredDraft owner={props.localDraft} documentId={submitted.documentId} title={title} />
      )}
      {viewKey !== null ? <SubmittedView key={viewKey} data={data} ports={ports} parts={parts} /> : <LoadingCard />}
      {place && createPortal(<button type="button" className={"fr-option " + styles.open} onClick={() => setMore(true)}>Povlačenje, prilozi, ocjena i upute</button>, place)}
      {/* Before the windows: the look is there when they open. */}
      {(more || graded || notice !== "") && <EditorSheetLook />}
      <Dialog open={more} onClose={() => setMore(false)} title="Uz predaju" page sheet>{more ? <div className={styles.beside}>{props.more}</div> : null}</Dialog>
      <Dialog open={graded} onClose={() => setGraded(false)} title={work.published ? PUBLISHED_TITLE[work.published.kind] : ""} page sheet>{graded ? <div className={styles.beside}>{props.published}</div> : null}</Dialog>
      <Dialog open={notice !== ""} onClose={() => setNotice("")} title="Potvrda predaje"><p role="alert">{notice}</p></Dialog>
    </>
  );
}
