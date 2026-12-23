"use client";

import { useRef, useState } from "react";
import { Button, Checkbox, Dialog, TextArea } from "@ductura/ui";

import { useFocusAfterWrite } from "../../../shared/actions/focus-after-write";
import { LoadAlert } from "../../../states/States";
import type { Rubric } from "../../rubric/rubric-model";
import { SubmissionNotice } from "../SubmissionNotice";
import { boundOf, judge, sendForSubmission, type Bound, type ShownSubmission } from "../shown-submission";
import { assessmentPublicationHr as t } from "./messages.hr";
import type { Call } from "./port";
import {
  inputOf, markedIds, previewRows, publishedDate, studentText, STUDENT_TEXT_MAX, type PublicationInput,
} from "./publication-model";
import { publishAssessment, type Published, type PublishFailure } from "./publication-port";
import type { Mark } from "./rubric-marks-model";
import { useRegion } from "../../../settings/region/use-region";

/**
 * NF-N-OBRAZ-WEB: publishing to the student. The private notes are kept apart (they sit above, labelled private);
 * here the teacher ticks the levels the student sees, writes the text for the student and confirms what will be
 * shown. The publication goes to the submission that was on screen at the first input (ARH-C1). "Objavljeno [datum]" appears only from the server's answer (B-6); a correction is a new publication.
 */
export function AssessmentPublication({ documentId, call, submission, rubric, rubricVersion, marks, onSessionEnd, onPublished }: {
  documentId: string; call: Call; submission: ShownSubmission; rubric: Rubric; rubricVersion: number; marks: readonly Mark[]; onSessionEnd?: () => void;
  /** NF-N-PRIGOVOR-WEB: told the server-confirmed publication (its id, and what it replaces) so a correction can answer an objection. */
  onPublished?: (publication: Published) => void;
}) {
  const region = useRegion("hr");
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [text, setText] = useState("");
  const [confirming, setConfirming] = useState<PublicationInput | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<PublishFailure | null>(null);
  const [published, setPublished] = useState<string | null>(null);
  /** The submission the first input was for; undefined while nothing was entered. */
  const [bound, setBound] = useState<Bound | undefined>(undefined);
  /** A send of this input got no answer, so nobody may say that nothing was published. */
  const [unsure, setUnsure] = useState(false);
  const focus = useFocusAfterWrite<HTMLDivElement>(failure);
  const sending = useRef(false);
  const safe = useRef<HTMLButtonElement>(null);

  const marked = markedIds(marks);
  const titleOf = new Map(rubric.map((c) => [c.id, c.title]));
  const rows = marks.filter((m) => marked.has(m.criterionId) && titleOf.has(m.criterionId))
    .sort((a, b) => (titleOf.get(a.criterionId) ?? "").localeCompare(titleOf.get(b.criterionId) ?? "", "hr"));
  const tooLong = studentText(text) === undefined;
  const input = inputOf(rubricVersion, marks, ticked, text);
  const shown = boundOf(submission.target);
  const verdict = judge(bound, submission.target);
  // Input waits until the submission on screen is confirmed; a started one stays editable.
  const closed = busy || (bound === undefined && shown === undefined);
  /** The first input fixes the submission; a later one keeps it, even after a new submission arrived. */
  const entered = () => { setFailure(null); if (bound === undefined) setBound(shown); };

  const send = async () => {
    if (confirming === null || sending.current) return;
    if (bound === undefined || verdict !== "ok") { setConfirming(null); focus.answered(); return; }
    sending.current = true;
    setBusy(true);
    setFailure(null);
    const sent = await sendForSubmission(bound, submission.recheck, (expected) => publishAssessment(call, documentId, confirming, expected ?? null));
    sending.current = false;
    setBusy(false);
    focus.answered();
    if ("refused" in sent) { setConfirming(null); return; }
    const answer = sent.result;
    if (answer.kind === "published") {
      // What was entered is out; a correction is for the submission shown when it is started.
      setUnsure(false);
      setBound(undefined);
      setPublished(answer.publishedAt);
      onPublished?.(answer);
      setConfirming(null);
    } else {
      setConfirming(null);
      const earlier = unsure || answer.unconfirmed === true;
      const unknown = answer.kind === "unconfirmed" || (earlier && (answer.kind === "conflict" || answer.kind === "unavailable"));
      setUnsure(earlier || unknown);
      setFailure(unknown ? { kind: "unconfirmed" } : answer);
      if (answer.kind === "signedOut") onSessionEnd?.();
    }
  };

  const date = published === null ? null : publishedDate(published, region);
  return (
    <section aria-label={t.heading}>
      <h3>{t.heading}</h3>
      <p>{t.help}</p>
      {published !== null && <p role="status" data-testid="objava-stanje">{date === null ? t.publishedNoDate : t.published(date)}</p>}
      {published !== null && <p className="note">{t.correctionNote}</p>}
      <fieldset>
        <legend>{t.levelsLegend}</legend>
        {rows.length === 0 ? <p className="note">{t.noMarks}</p> : rows.map((m) => {
          const criterion = rubric.find((c) => c.id === m.criterionId)!;
          return <Checkbox key={m.criterionId} label={t.showLevel(criterion.title, criterion.levels[m.level!].label)}
            checked={ticked.has(m.criterionId)} disabled={closed}
            onChange={(event) => { entered(); setTicked((now) => { const next = new Set(now); if (event.target.checked) next.add(m.criterionId); else next.delete(m.criterionId); return next; }); }} />;
        })}
      </fieldset>
      <TextArea label={t.textLabel} hint={t.textHint} rows={3} value={text} maxLength={STUDENT_TEXT_MAX + 1} disabled={closed}
        onChange={(event) => { entered(); setText(event.target.value); }} />
      {tooLong && <LoadAlert body={t.tooLong(STUDENT_TEXT_MAX)} />}
      <Button type="button" disabled={closed || verdict !== "ok" || input === null} onClick={() => { entered(); setConfirming(input); }}>{published === null ? t.publish : t.correct}</Button>
      {busy && <p role="status">{t.working}</p>}
      <div ref={focus.ref} tabIndex={-1}>
        {/* While nothing was entered, the marks above already say why; without a rubric there are none. */}
        {(bound !== undefined || rubric.length === 0) && <SubmissionNotice verdict={verdict} submission={submission} unsure={unsure}
          onContinue={bound === undefined ? undefined : () => { setFailure(null); setBound(shown); }} />}
        {failure !== null && <LoadAlert body={failure.unconfirmed ? `${t[failure.kind]} ${t.earlierUnknown}` : t[failure.kind]} />}
      </div>
      <Dialog open={confirming !== null} title={t.confirmTitle} initialFocus={safe} dismissible={!busy} onClose={() => { if (!busy) setConfirming(null); }}
        actions={<>
          <Button tone="primary" busy={busy} onClick={() => void send()}>{t.confirmSend}</Button>
          <Button ref={safe} tone="secondary" disabled={busy} onClick={() => setConfirming(null)}>{t.cancel}</Button>
        </>}>
        {confirming !== null && <>
          <p>{t.confirmLevels}</p>
          {confirming.selectedLevels.length === 0 ? <p>{t.confirmNoLevels}</p>
            : <ul data-testid="objava-razine">{previewRows(rubric, confirming).map((r) => <li key={r.title}>{`${r.title}: ${r.level}`}</li>)}</ul>}
          <p>{t.confirmText}</p>
          <p data-testid="objava-tekst">{confirming.feedback ?? t.confirmNoText}</p>
        </>}
      </Dialog>
    </section>
  );
}
