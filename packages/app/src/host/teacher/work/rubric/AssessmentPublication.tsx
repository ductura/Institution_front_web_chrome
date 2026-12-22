"use client";

import { useRef, useState } from "react";
import { Button, Checkbox, Dialog, TextArea } from "@ductura/ui";

import { LoadAlert } from "../../../states/States";
import type { Rubric } from "../../rubric/rubric-model";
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
 * shown. "Objavljeno [datum]" appears only from the server's answer (B-6); a correction is a new publication.
 */
export function AssessmentPublication({ documentId, call, rubric, rubricVersion, marks, onSessionEnd, onPublished }: {
  documentId: string; call: Call; rubric: Rubric; rubricVersion: number; marks: readonly Mark[]; onSessionEnd?: () => void;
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
  const sending = useRef(false);
  const safe = useRef<HTMLButtonElement>(null);

  const marked = markedIds(marks);
  const titleOf = new Map(rubric.map((c) => [c.id, c.title]));
  const rows = marks.filter((m) => marked.has(m.criterionId) && titleOf.has(m.criterionId))
    .sort((a, b) => (titleOf.get(a.criterionId) ?? "").localeCompare(titleOf.get(b.criterionId) ?? "", "hr"));
  const tooLong = studentText(text) === undefined;
  const input = inputOf(rubricVersion, marks, ticked, text);
  const reset = () => { setFailure(null); };

  const send = async () => {
    if (confirming === null || sending.current) return;
    sending.current = true;
    setBusy(true);
    setFailure(null);
    const answer = await publishAssessment(call, documentId, confirming);
    sending.current = false;
    setBusy(false);
    if (answer.kind === "published") {
      setPublished(answer.publishedAt);
      onPublished?.(answer);
      setConfirming(null);
    } else {
      setConfirming(null);
      setFailure(answer);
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
            checked={ticked.has(m.criterionId)} disabled={busy}
            onChange={(event) => { reset(); setTicked((now) => { const next = new Set(now); if (event.target.checked) next.add(m.criterionId); else next.delete(m.criterionId); return next; }); }} />;
        })}
      </fieldset>
      <TextArea label={t.textLabel} hint={t.textHint} rows={3} value={text} maxLength={STUDENT_TEXT_MAX + 1} disabled={busy}
        onChange={(event) => { reset(); setText(event.target.value); }} />
      {tooLong && <LoadAlert body={t.tooLong(STUDENT_TEXT_MAX)} />}
      <Button type="button" disabled={busy || input === null} onClick={() => setConfirming(input)}>{published === null ? t.publish : t.correct}</Button>
      {busy && <p role="status">{t.working}</p>}
      {failure !== null && <LoadAlert body={failure.unconfirmed ? `${t[failure.kind]} ${t.earlierUnknown}` : t[failure.kind]} />}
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
