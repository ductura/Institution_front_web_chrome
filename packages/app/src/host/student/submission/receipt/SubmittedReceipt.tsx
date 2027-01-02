"use client";

// NF-3 PR-11 (E-11d, R-40, PD-8): step 5 of a work with a signed receipt. Besides the receipt it reads
// what the receipt stands for, "Što je predano", and the process summary of the submitted work, so
// "Otvori sažetak procesa" shows PD-1 rather than "unavailable". Every read is the server's; a read
// that fails says so on its own line and never changes the receipt (B-6).
import { useEffect, useRef, useState } from "react";

import { createApi } from "../../../../../../../src/client/api.ts";
import { readStudentConfirmationCode, type ConfirmationCodeRead } from "../../../../../../../src/client/confirmation-code.ts";
import { createEventDisputes } from "../../../../../../../src/client/event-disputes.ts";
import { useOnline } from "../../../../../../../src/client/online-status.ts";
import { fetchProcessSummary } from "../../../../../../../src/client/process-summary.ts";
import { loadNotes, type NotesRead } from "../../../../../../../src/components/predaja/BeforeSubmit.tsx";
import { readWork } from "../../../../../../../src/components/student/Submission.tsx";

import { notesCall, readStepChecks, verifySummaryWork, type ClientAnswer, type StepSummary, type StepWork } from "../summary/model";
import SummaryPanel from "../summary/SummaryPanel";
import { useDeclarationGate, opensSending, serverGate, type GateRead } from "../summary/declaration-gate";
import { wordCount } from "../submit/model";
import { useReceiptWords } from "../receipt-words";
import { givenLines, receiptGaps } from "./given";
import ReceiptScreen, { type ReceiptScreenProps } from "./ReceiptScreen";
import SubmittedOverview from "../../../submitted/SubmittedOverview";
import { replayLink } from "../../../shared/replay-entry/entry";
import SubmittedFileMap from "../../../shared/submitted-file-map/SubmittedFileMap";
import { similarityMessages } from "../../../shared/similarity/messages.hr";
import SimilarityLink from "../../../shared/similarity/SimilarityLink";
import look from "../../look/look.module.css";
import { cx } from "../steps/Flow";
import flow from "../steps/flow.module.css";
import SheetSummary from "../sheet/SheetSummary";
import { historyText } from "../history/messages.hr";
import { submittedNotices } from "../../../../../../../src/components/editor/submission-rehearsal/word-range";
import { warningsOf } from "../length/submitted-warnings";

/** What the page reads for a submitted work; the server's routes by default, recorded ones in tests. */
export type SubmittedPorts = {
  readonly readWork: typeof readWork;
  readonly readSummary: typeof fetchProcessSummary;
  readonly listNotes: (assignmentId: string) => Promise<ClientAnswer>;
  readonly gate: GateRead;
  /** S-08: the confirmation code of the signed receipt. */
  readonly readCode: (assignmentId: string) => Promise<ConfirmationCodeRead>;
};

const SERVER: SubmittedPorts = {
  readWork: (id) => readWork(id),
  readSummary: (documentId) => fetchProcessSummary(documentId),
  listNotes: (assignmentId) => createApi()("student.submission-notes.get", { params: { assignmentId }, query: undefined, body: undefined }) as Promise<ClientAnswer>,
  gate: serverGate,
  readCode: (assignmentId) => readStudentConfirmationCode(createApi(), assignmentId),
};

const DISPUTES = createEventDisputes(createApi());

type Read = { readonly confirmed?: { readonly documentId: string; readonly revision: number } | null; readonly summary: StepSummary | { readonly kind: "loading" }; readonly words: number | null | "loading" };

export type SubmittedReceiptProps = Omit<ReceiptScreenProps, "summary" | "given"> & {
  readonly read: Extract<ReceiptScreenProps["read"], { kind: "potvrdeno" }>;
  readonly title?: string;
  readonly course?: string;
  readonly ports?: SubmittedPorts;
  readonly onSignIn: () => void;
};

export default function SubmittedReceipt(props: SubmittedReceiptProps) {
  const { submissionId, documentId, revision, artifactSha256 } = props.read.receipt.payload;
  return <ReceiptWork key={JSON.stringify([submissionId, documentId, revision, artifactSha256])} {...props} />;
}

function ReceiptWork({ ports = SERVER, onSignIn, title, course, ...screen }: SubmittedReceiptProps) {
  const { assignmentId, revision, submissionId, documentId: submittedId, artifactSha256 } = screen.read.receipt.payload;
  const online = useOnline();
  const words = useReceiptWords();
  const { gate } = useDeclarationGate(assignmentId, ports.gate);
  const [notes, setNotes] = useState<NotesRead>({ kind: "loading" });
  const [work, setWork] = useState<Read>({ summary: { kind: "loading" }, words: "loading" });
  const [attempt, setAttempt] = useState(0);
  // The page gives a new onSignIn on every render; the read must not run again for it.
  const signIn = useRef(onSignIn);
  signIn.current = onSignIn;

  useEffect(() => {
    let live = true;
    setWork({ summary: { kind: "loading" }, words: "loading" });
    // Share the first read for the words and the summary. Only the fact controls need a fresh confirmation.
    const opened = ports.readWork(assignmentId).catch(() => ({ kind: "unavailable" as const }));
    const checks = readStepChecks(assignmentId, { readWork: () => opened as Promise<StepWork>, readSummary: ports.readSummary });
    void Promise.all([opened, checks]).then(([text, { summary, opening }]) => {
      if (!live) return;
      if (summary.kind === "signIn") return signIn.current();
      // A local count of the verified text. Revision numbers alone are not unique.
      const words = text.kind === "ready" && text.documentId === submittedId && text.revision === revision
        && text.snapshot?.hash === artifactSha256 && /^[0-9a-f]{64}$/.test(artifactSha256) ? wordCount(text.nodes) : null;
      setWork({ summary, words });
      if (words !== null && opening?.revision === revision) {
        void verifySummaryWork(assignmentId, opening, true, ports.readWork).then((confirmed) => {
          if (live && confirmed) setWork({ summary, words, confirmed });
        });
      }
    });
    return () => { live = false; };
  }, [assignmentId, revision, submittedId, artifactSha256, ports, attempt]);

  useEffect(() => {
    let live = true;
    void loadNotes(notesCall({ list: ports.listNotes, add: async () => ({ ok: false, status: 0 }) }), assignmentId)
      .then((read) => { if (live) setNotes(read); });
    return () => { live = false; };
  }, [assignmentId, ports]);

  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setCode(null);
    void ports.readCode(assignmentId).then((read) => { if (live) setCode(read.kind === "ok" ? read.code : null); }, () => undefined);
    return () => { live = false; };
  }, [assignmentId, ports, attempt]);

  const given = words === null ? undefined : givenLines({ revision, words: work.words, declaration: gate, notes }, words);
  const summary = work.summary.kind === "signIn" ? { kind: "error" as const } : work.summary;
  const documentId = summary.kind === "ready" ? summary.documentId : null;
  const confirmedWork = work.confirmed?.documentId === screen.read.receipt.payload.documentId && work.confirmed?.revision === revision
    ? work.confirmed : null;
  // Only the summary of the very revision the receipt names may say when the record was broken.
  const gapLines = words !== null && confirmedWork !== null && summary.kind === "ready" ? receiptGaps(summary.summary, words) : [];
  const replay = screen.workHref + "/reprodukcija";
  const matches = typeof work.words === "number";
  return (
    <>
      <div className={flow.anchor} id="potvrda-rada" tabIndex={-1}>
        <ReceiptScreen {...screen} {...(given === undefined ? {} : { given })} gapLines={gapLines} code={code} length={submittedNotices(warningsOf(submissionId))} summary={<>
          {/* WEB-V14-SHEET-SUBMIT: the kind and counts of a spreadsheet work; nothing for any other kind. */}
          <SheetSummary assignmentId={assignmentId} revision={revision} onSignIn={() => signIn.current()} />
          <SummaryPanel confirmedWork={confirmedWork} replayHref={replayLink(replay, "receipt") + "&predano=" + revision} summary={summary} notes={notes} submitted confirmed={opensSending(gate)} kind={screen.kind}
            online={online} workHref={screen.workHref} onRetry={() => setAttempt((n) => n + 1)}
            assignmentId={assignmentId} disputes={documentId === null ? undefined : { port: DISPUTES, documentId }}
            onAddNote={async () => ({ kind: "nepoznato" })} onNoteAdded={() => undefined} />
        </>} />
      </div>
      {/* The way to the submitted version and how it was written, under the receipt itself. */}
      <div className={cx(look.mz, flow.part)}>
        <SubmittedOverview role="student" revision={revision} submittedAt={screen.read.receipt.payload.requestedAt} replayHref={replay}
          sessions={matches && summary.kind === "ready" ? summary.summary.sessions.items : undefined}
          heading={<h2>{title || course || "Pregled predaje"}</h2>}>
          <a href={screen.workHref}>Otvori rad</a>
          <a href={screen.workHref + "/podrijetlo-teksta"}>Podrijetlo teksta</a>
          {documentId !== null && <SimilarityLink documentId={documentId}><a href={screen.workHref + "/podudarnost"}>{similarityMessages.title}</a></SimilarityLink>}
          <a href="#potvrda-rada">Potvrda predaje</a>
          <a href="#povijest-predaja">{historyText.title}</a>
        </SubmittedOverview>
      </div>
      {typeof submittedId === "string" && <div className={cx(look.mz, flow.part)}>
        <SubmittedFileMap key={submittedId} documentId={submittedId} paragraphHref={(id) => replayLink(replay, "receipt", { kind: "paragraph", id })} />
      </div>}
    </>
  );
}
