"use client";

// Step 3, E-8 "Prije predaje" (WEB-25, WEB-2108, VIZ-S4): the text that would be submitted with the checks beside it,
// and the process summary (PD-1) under them. The checks inform; only an
// unconfirmed declaration sends the student back to step 2 (C-3); pastes, gaps in the record and the form
// check never hold the submission (PRODUCT §5 rule 11). Whether the declaration is confirmed is read from the
// server (PIL-K-IZJAVA-VRATA), never from this browser; a failed read does not open the next step.
import { Button, LinkArrow, OptionGroup, StepPlaces } from "@ductura/ui";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { replayLink } from "../../../shared/replay-entry/entry";
import { createApi } from "../../../../../../../src/client/api.ts";
import { createEventDisputes } from "../../../../../../../src/client/event-disputes.ts";
import { useOnline } from "../../../../../../../src/client/online-status.ts";
import { fetchProcessSummary } from "../../../../../../../src/client/process-summary.ts";
import { loadNotes, saveNote, type NotesRead, type SummaryRead } from "../../../../../../../src/components/predaja/BeforeSubmit.tsx";
import { stepHref } from "../../../../../../../src/components/predaja/flow.ts";
import type { Stage } from "../../../../../../../src/components/predaja/stage.ts";
import { readWork } from "../../../../../../../src/components/student/Submission.tsx";

import { FormatCheckView, readFormatCheck, type FormatRead } from "../../../editor/format-check/FormatCheck";
import { formatCheckText as formatWords } from "../../../editor/format-check/messages.hr";
import { linesOf, summaryOf } from "../../../editor/format-check/panel-model";
import CheckItem from "./CheckItem";
import { checksView, choiceOpen, type Check } from "./checks-model";
import { LoadAlert } from "../../../states/States";
import SheetSummary from "../sheet/SheetSummary";
import SourceCheck from "../existence/SourceCheck";
import { LengthLine } from "../length/LengthNote";
import { useRequirements, type RequirementsRead } from "../length/use-requirements";
import { FlowDuo, FlowFoot, FlowStep } from "../steps/Flow";
import flow from "../steps/flow.module.css";
import StepLink from "../steps/StepLink";
import WorkSheet from "../steps/WorkSheet";
import type { TextNode } from "../work-read";
import { stepsText } from "../steps/messages.hr";
import { checksText as c } from "./messages.hr";
import styles from "./BeforeSubmitStep.module.css";
import SummaryPanel from "./SummaryPanel";
import { opensSending, serverGate, useDeclarationGate, type GateRead } from "./declaration-gate";
import { conversationsLine, serverAttachedCount, type AttachedCount, type AttachedCountRead } from "../declaration/attached-count";
import { beforeSubmission, declarationText as declarationWords } from "./declaration-gate";
import { readStepChecks, verifySummaryWork, type SummaryPorts } from "./model";
import { NOTES } from "./notes-port";
import { pastesOf, type Place } from "./places";
import { pasteWhen } from "./panel-model";
import LateRule from "../submit/LateRule";
import type { LateRuleRead } from "../submit/late-rule";
import { lateLine, timingTag, type Timing } from "../submit/timing";
import { routerPath } from "../../../../bases";
import DeclarationDialog from "../declaration/DeclarationDialog";
import { useFocusAfterDialog, useOpener } from "../declaration/dialog-model";
import { deviceHasPending } from "../submit/local-hold";
import { rememberChoice } from "../submit/newer-choice";
import type { Confirmed, NewerChoice } from "../submit/newer-local";
import { submitText } from "../submit/messages.hr";

const PORTS: SummaryPorts = { readWork: (id) => readWork(id), readSummary: (documentId) => fetchProcessSummary(documentId) };

// The supplements and disputes of the summary's events (WEB-1305): one read per work.
const DISPUTES = createEventDisputes(createApi());

export type BeforeSubmitStepProps = {
  readonly assignmentId: string;
  readonly stage: Stage;
  /** The kind of work ("Seminarski rad"), the tag beside both titles, when the server names it. */
  readonly kind?: string;
  /** Ignored (PIL-K-IZJAVA-VRATA): step 2's hand-off in the address no longer opens anything; the server decides. */
  readonly declaredFor?: string;
  readonly hrefOf: (path: string) => string;
  /** The work's page, where the summary's links to places in the text lead. */
  readonly workHref: string;
  readonly onSignIn: () => void;
  /** The declaration's gate; the server's by default, a recorded one in tests. */
  readonly declarationGate?: GateRead;
  /** Where the deadline stands, with the teacher's exception (NF-3 PR-17); from `stage` when not given. */
  readonly timing?: Timing;
  /** NF-3 PR-10 (INT-16): whether this device holds text the server has not confirmed; the journal by default. */
  readonly hasNewer?: (documentId: string) => Promise<boolean>;
  /** F4-PRE-R02: the conversations that go with the declaration; the server's by default. */
  readonly attachedConversations?: AttachedCountRead;
  /** IDE-F3-WEB-PREDAJA-BLOK: the assignment's word range; the server's by default, a recorded one in tests. */
  readonly readRequirements?: RequirementsRead;
  /** 5-M21: the assignment's rule after the deadline; the server's by default, a recorded one in tests. */
  readonly readLateRule?: LateRuleRead;
};

export default function BeforeSubmitStep({
  assignmentId, stage, kind, hrefOf, workHref, onSignIn, declarationGate = serverGate, timing: given, hasNewer = deviceHasPending,
  attachedConversations = serverAttachedCount, readRequirements, readLateRule,
}: BeforeSubmitStepProps) {
  const [attached, setAttached] = useState<AttachedCount | null | "loading">("loading");
  const router = useRouter();
  const online = useOnline();
  const hint = useId();
  const [summary, setSummary] = useState<SummaryRead>({ kind: "loading" });
  const [documentId, setDocumentId] = useState<string | null>(null);
  // NF-3 PR-3: the places left for a source in the server's text; null while unread or unreadable.
  const [places, setPlaces] = useState<readonly Place[] | null | "loading">("loading");
  const [words, setWords] = useState<number | null>(null);
  const [nodes, setNodes] = useState<readonly TextNode[] | undefined>(undefined);
  const requirements = useRequirements(assignmentId, readRequirements);
  const [attempt, setAttempt] = useState(0);
  const [notes, setNotes] = useState<NotesRead>({ kind: "loading" });
  const [noteOpen, setNoteOpen] = useState(false);
  // E-8 (R-36): a closed note form gives the focus back to "Dodaj napomenu", not to the page.
  const noteOpener = useRef<HTMLElement | null>(null);
  const showNote = (open: boolean) => {
    setNoteOpen(open);
    if (!open) requestAnimationFrame(() => { noteOpener.current?.focus(); noteOpener.current = null; });
  };
  // NF-3 PR-5 (PD-10): the declaration as a dialog, without leaving this step.
  const [declaring, setDeclaring] = useState(false);
  const nextButton = useRef<HTMLButtonElement>(null);
  // NF-3 PR-10 (E-8c): the revision the server confirmed, a newer one on this device, and the student's choice.
  const [reference, setReference] = useState<Confirmed | null>(null);
  const [confirmedWork, setConfirmedWork] = useState<Confirmed | null>(null);
  const [newer, setNewer] = useState(false);
  const [version, setVersion] = useState<NewerChoice | null>(null);
  // The declaration as the server holds it for the current revision (PIL-K-IZJAVA-VRATA).
  const { gate, reload: readGate } = useDeclarationGate(assignmentId, declarationGate);
  const confirmed = opensSending(gate);
  // F4-PRE-R02: read again with the gate, so a change made in PD-10 shows here too.
  useEffect(() => {
    let live = true;
    void attachedConversations(assignmentId).then((n) => { if (live) setAttached(n); }, () => { if (live) setAttached(null); });
    return () => { live = false; };
  }, [assignmentId, attachedConversations, gate]);
  // The latest sign-in callback, so a new one from the page does not read the summary again.
  const signIn = useRef(onSignIn);
  useEffect(() => { signIn.current = onSignIn; });
  useEffect(() => { if (gate.kind === "signedOut") signIn.current(); }, [gate.kind]);
  useEffect(() => {
    let live = true;
    setReference(null);
    setSummary({ kind: "loading" });
    setPlaces("loading");
    setWords(null);
    void readStepChecks(assignmentId, PORTS).then(({ opening, summary: read, places: found, words: counted, confirmed: work, nodes: text }) => {
      if (!live) return;
      setPlaces(found);
      setWords(counted ?? null);
      setNodes(text);
      setConfirmedWork(work ?? null);
      if (read.kind === "signIn") signIn.current();
      else {
        setSummary(read);
        // The same document keeps the same marks: a repeated read of the summary does not read them again.
        if (read.kind === "ready") {
          setDocumentId(read.documentId);
          void verifySummaryWork(assignmentId, opening, false, PORTS.readWork).then((value) => { if (live) setReference(value); });
        }
      }
    });
    return () => { live = false; };
  }, [assignmentId, attempt]);
  useEffect(() => {
    let live = true;
    void loadNotes(NOTES, assignmentId).then((read) => { if (live) setNotes(read); });
    return () => { live = false; };
  }, [assignmentId]);

  // Looked at once the confirmed revision is known, and again when the connection comes back.
  useEffect(() => {
    if (confirmedWork === null) return undefined;
    let live = true;
    const look = () => { void hasNewer(confirmedWork.documentId).then((found) => found === true, () => false).then((found) => { if (live) setNewer(found); }); };
    look();
    window.addEventListener("online", look);
    return () => { live = false; window.removeEventListener("online", look); };
  }, [confirmedWork, hasNewer]);

  // The fifth check, "Pravila oblika", read here so its count joins the ring (WEB-PREDAJA-SAZETO).
  const [format, setFormat] = useState<FormatRead>({ kind: "loading" });
  const [formatAttempt, setFormatAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setFormat({ kind: "loading" });
    void readFormatCheck(assignmentId, PORTS.readWork).then((found) => { if (live) setFormat(found); });
    return () => { live = false; };
  }, [assignmentId, formatAttempt]);

  const retry = () => setAttempt((n) => n + 1);
  const submitted = stage.kind === "submitted";
  // WEB-NUZ-PREDAJA-1 (PR-2): the same words and the same "Što još fali" as the rehearsal in the editor.
  const declarationText = declarationWords(gate);
  const missing = beforeSubmission(gate, null);
  // G-8, PR-3: "Dalje" is always there; closed, it names its one reason (offline, or the declaration).
  const choosing = newer && confirmedWork !== null;
  const nextHint = !confirmed ? (gate.kind === "missing" ? c.nextWhy : declarationText) : choiceOpen(choosing, version) ? c.newerWhy : undefined;
  const declarationId = `${hint}-izjava`;
  const nextClosed = !online || nextHint !== undefined;
  const describedBy = !online ? "sb-off" : nextHint === undefined ? undefined : hint;
  const timing: Timing = given ?? (stage.kind === "closed" ? { kind: "late", dueAt: stage.dueAt } : stage);
  const late = lateLine(timing);
  const pastes = summary.kind === "ready" ? pastesOf(summary.summary) : null;
  const go = (step: "izjava" | "slanje" | "potvrda") => router.push(routerPath(hrefOf(stepHref(assignmentId, step))));
  const onward = () => {
    if (nextClosed) return;
    if (choosing && version !== null) rememberChoice(assignmentId, confirmedWork, version);
    go("slanje");
  };
  const declareLabel = useOpener(gate);
  useFocusAfterDialog(declaring, declareLabel, nextButton);
  const openNote = () => {
    if (!online || notes.kind !== "ready") return;
    noteOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setNoteOpen(true);
    requestAnimationFrame(() => document.getElementById("sb-notes")?.scrollIntoView({ block: "center" }));
  };

  // WEB-PREDAJA-SAZETO: the five checks at a glance; each opens to its full sentence and its details.
  const view = checksView({
    declaration: confirmed ? "confirmed" : gate.kind === "loading" || gate.kind === "signedOut" ? "loading" : gate.kind === "unavailable" ? "unavailable" : "missing",
    conversations: attached === "loading" ? "loading" : attached === null ? null : attached.attached,
    places: places === "loading" ? "loading" : places === null ? null : places.length,
    pastes: summary.kind === "loading" ? "loading" : pastes === null ? null : pastes.listed.length,
    format: format.kind === "loading" ? "loading" : format.kind === "unavailable" ? null : format.kind === "noText" ? "noText" : format.result.deviations,
    // The headline and the ring agree with "Dalje": once a version is picked, the choice is done.
    online, choosing: choiceOpen(choosing, version),
  });
  const look = view.checks.filter((check) => check.state !== "ok");
  const fine = view.checks.filter((check) => check.state === "ok");
  const formatSentence = format.kind === "loading" ? formatWords.loading : format.kind === "noText" ? formatWords.noText
    : format.kind === "unavailable" ? formatWords.unavailable
    : linesOf(format.result).length === 0 ? formatWords.noRules : summaryOf(format.result);
  const item = (check: Check, variant: "row" | "word") => {
    switch (check.key) {
      case "places": return (
        <CheckItem key={check.key} check={check} variant={variant} unread={places === null}
          sentence={places === "loading" ? c.placesLoading : places === null ? c.placeholdersUnknown
            : places.length === 0 ? c.placeholdersNone : c.placesCount.replace("{n}", String(places.length))}>
          {places !== "loading" && places !== null && places.length > 0 && <>
            <StepPlaces>{places.map((place, i) => <li key={`${place.where}-${i}`}><a href={workHref}>{`${place.where} (${place.mark})`}</a></li>)}</StepPlaces>
            <span className="meta">{c.placeMeta}</span>
          </>}
        </CheckItem>);
      case "format": return (
        <CheckItem key={check.key} check={check} variant={variant} sentence={formatSentence}>
          {format.kind === "ready" || format.kind === "unavailable"
            ? <FormatCheckView read={format} onRetry={() => setFormatAttempt((n) => n + 1)} /> : undefined}
        </CheckItem>);
      case "declaration": return (
        <CheckItem key={check.key} check={check} variant={variant} sentence={declarationText} sentenceId={declarationId}
          open={variant === "row" && (declareLabel !== null || gate.kind === "unavailable")}>
          {declareLabel !== null && <Button tone="ghost" size="small" onClick={() => setDeclaring(true)}>{declareLabel}</Button>}
          {gate.kind === "unavailable" && <Button tone="secondary" onClick={readGate}>{c.declarationRetry}</Button>}
        </CheckItem>);
      case "conversations": return <CheckItem key={check.key} check={check} variant={variant} sentence={conversationsLine(attached)} />;
      case "pastes": return (
        <CheckItem key={check.key} check={check} variant={variant} unread={summary.kind !== "loading" && pastes === null}
          sentence={summary.kind === "loading" ? c.pastedLoading
            : pastes === null ? c.pastedUnknown
            : pastes.listed.length === 0 ? c.pastedNone
            : c.pastedCount.replace("{n}", String(pastes.listed.length))}>
          {summary.kind !== "loading" && pastes !== null && <>
            {pastes.listed.length > 0 && <StepPlaces>{pastes.listed.map((paste, i) => <li key={`${paste.at.from}-${i}`}><a href={workHref}>{pasteWhen(paste.at)}</a></li>)}</StepPlaces>}
            <span className="meta">{c.pastedMeta.replace("{n}", String(pastes.threshold)).replace("{smaller}", String(pastes.smaller))}</span>
          </>}
        </CheckItem>);
    }
  };

  return (
    <>
      <FlowStep title={c.title} current={3} sub={stepsText.intro} tag={online ? timingTag(timing) ?? kind : c.offlineTag}>
        <FlowDuo work paper={<WorkSheet nodes={nodes} />}>
          {late !== null && <p id="sb-late">{late}</p>}
          {online && <LateRule assignmentId={assignmentId} past={late !== null} read={readLateRule} />}
          {/* S-08 R8: the frame in the error colour, with no link under it. */}
          {stage.kind === "unavailable" && <LoadAlert body={c.unavailable} />}
          {!online && <p role="status" id="sb-off">{c.offline}</p>}
          {/* WEB-PREDAJA-SAZETO (Daniel 12. 12.): the ring, then what is worth a look, then what is fine in one line. */}
          <div className={styles.head}>
            <svg className={styles.ring} viewBox="0 0 44 44" aria-hidden="true" data-ready={view.headline === "ready" || undefined}>
              <circle cx="22" cy="22" r="20" className={styles.track} />
              <circle cx="22" cy="22" r="20" className={styles.arc} pathLength={view.total}
                strokeDasharray={`${view.ok} ${view.total}`} transform="rotate(-90 22 22)" />
              <text x="22" y="22" dominantBaseline="central" textAnchor="middle">{`${view.ok}/${view.total}`}</text>
            </svg>
            <div>
              <p className={styles.headline}>
                <span className="visually-hidden">{c.ring.replace("{ok}", String(view.ok)).replace("{total}", String(view.total))}. </span>
                {c.headline[view.headline]}
              </p>
              {/* What holds the submission, the rehearsal's words (WEB-NUZ-PREDAJA-1); the note folded under it. */}
              <details className={styles.missing}>
                <summary>{gate.kind === "loading" ? c.declarationChecking : missing.count === 0 ? c.missingNothing : missing.items.map((item) => item.text).join(" ")}</summary>
                <span className="meta">{c.missingMeta}</span>
              </details>
            </div>
          </div>
          {/* IDE-F3-WEB-PREDAJA-BLOK: too few or too many words, in the open and with the way to the text; "Dalje" stays open. */}
          <LengthLine words={words} requirements={requirements} workHref={workHref} />
          {look.length > 0 && <section aria-labelledby={`${hint}-look`}>
            <h2 className={styles.groupTitle} id={`${hint}-look`}>{c.lookTitle}</h2>
            <div className={styles.rows}>{look.map((check) => item(check, "row"))}</div>
          </section>}
          {fine.length > 0 && <section className={styles.fine} aria-labelledby={`${hint}-ok`}>
            <h2 className={styles.groupTitle} id={`${hint}-ok`}>{c.okTitle}</h2>
            <div className={styles.words}>{fine.map((check) => item(check, "word"))}</div>
          </section>}
          {/* E12: the sources in the catalogues, only on its button; it stands outside the ring and "Dalje" never waits for it. */}
          {online && nodes !== undefined && <div data-editor-look="" style={{ display: "contents" }}><div data-ogl="">
            <SourceCheck assignmentId={assignmentId} />
          </div></div>}
          {choosing && (
            <section className={flow.block} aria-labelledby={`${hint}-ver`}>
              <h2 id={`${hint}-ver`}>{submitText.newer.title}</h2>
              <p>{submitText.newer.text}</p>
              <OptionGroup legend={c.newerLegend} name="sb-ver" value={version ?? ""}
                onChange={(value) => setVersion(value as NewerChoice)}
                options={[
                  { value: "latest", label: submitText.newer.latest },
                  { value: "confirmed", label: submitText.newer.confirmed.replace("{n}", String(confirmedWork.revision)) },
                ]} />
              <p className={flow.fine}>{c.newerMeta}</p>
            </section>
          )}
          {/* WEB-V14-SHEET-SUBMIT: a spreadsheet work shows its kind and counts; any other work shows nothing here. */}
          <SheetSummary assignmentId={assignmentId} onSignIn={() => signIn.current()} />
          {online && nextHint !== undefined && <p className={flow.fine} id={hint}>{nextHint}</p>}
          {/* Daniel 12. 12.: "Natrag" on the left, "Dalje" on the right, the note exactly between them. */}
          <FlowFoot>
            <Button tone="secondary" onClick={() => go("izjava")}>{c.back}</Button>
            <StepLink href="#sb-notes" onClick={openNote}>{c.note}<span className="visually-hidden">{c.noteOptional}</span><LinkArrow /></StepLink>
            <Button ref={nextButton} aria-disabled={nextClosed || undefined} aria-describedby={describedBy} onClick={onward}>{c.next}</Button>
          </FlowFoot>
        </FlowDuo>
      </FlowStep>
      <DeclarationDialog assignmentId={assignmentId} open={declaring} declarationGate={declarationGate} onSignIn={() => signIn.current()}
        onClose={() => { setDeclaring(false); readGate(); }} />
      <SummaryPanel summary={summary} confirmedWork={submitted ? null : reference} notes={notes} submitted={submitted} confirmed={confirmed} kind={kind}
        online={online} workHref={workHref} onRetry={retry} replayHref={replayLink(hrefOf(`/student/radni-prostor/${assignmentId}/reprodukcija`), "submission")}
        assignmentId={assignmentId} declarationKey={gate} disputes={documentId === null ? undefined : { port: DISPUTES, documentId }} noteOpen={noteOpen} onNoteOpen={showNote}
        onAddNote={(text) => saveNote(NOTES, assignmentId, text)}
        onNoteAdded={(note) => setNotes((now) => now.kind === "ready" ? { kind: "ready", notes: [...now.notes, note] } : now)} />
    </>
  );
}
