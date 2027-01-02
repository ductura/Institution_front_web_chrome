"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Checkbox, Dialog, TextArea } from "@ductura/ui";

import { useFocusAfterWrite } from "../../../shared/actions/focus-after-write";
import { LoadAlert } from "../../../states/States";
import type { Rubric } from "../../rubric/rubric-model";
import { SubmissionNotice } from "../SubmissionNotice";
import { boundOf, judge, sendForSubmission, type ShownSubmission } from "../shown-submission";
import css from "./AssessmentPublication.module.css";
import { assessmentPublicationHr as t } from "./messages.hr";
import type { Call } from "./port";
import {
  filledText, inputOf, markedIds, previewRows, publishedDate, studentText, STUDENT_TEXT_MAX, templateOf, unassessed,
  type PublicationInput,
} from "./publication-model";
import { dropPublicationDraft, keepPublicationDraft, readPublicationDraft, type Feedback, type PublicationDraft as Draft } from "./publication-draft";
import { publishAssessment, type Published, type PublishFailure } from "./publication-port";
import type { Mark } from "./rubric-marks-model";
import { useRegion } from "../../../settings/region/use-region";

const empty: Feedback = { text: "", ticked: new Set<string>(), texts: new Map<string, string>(), excluded: new Set<string>() };
const toggled = (set: ReadonlySet<string>, id: string, on: boolean): ReadonlySet<string> => {
  const next = new Set(set);
  if (on) next.add(id);
  else next.delete(id);
  return next;
};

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
  const [draft, setDraft] = useState<Draft | null>(() => readPublicationDraft(documentId, rubricVersion));
  /** The form shows what was written before the page was loaded again. */
  const [restored, setRestored] = useState(() => draft !== null);
  useEffect(() => { if (draft !== null) keepPublicationDraft(documentId, rubricVersion, draft); }, [documentId, rubricVersion, draft]);
  const [last, setLast] = useState<(Draft & { at: string }) | null>(null);
  const [confirming, setConfirming] = useState<PublicationInput | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<PublishFailure | null>(null);
  /** A send of this input got no answer, so nobody may say that nothing was published. */
  const [unsure, setUnsure] = useState(false);
  const focus = useFocusAfterWrite<HTMLDivElement>(failure);
  const sending = useRef(false);
  const safe = useRef<HTMLButtonElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

  const marked = markedIds(marks);
  const titleOf = new Map(rubric.map((c) => [c.id, c.title]));
  const levelOf = new Map(marks.flatMap((m) => (m.level === null ? [] : [[m.criterionId, m.level] as const])));
  const rows = [...rubric].sort((a, b) => a.title.localeCompare(b.title, "hr"));
  // Only prefill a correction for the submission that received the publication.
  // An unfinished edit, in contrast, stays bound until the teacher transfers it.
  const shown = boundOf(submission.target);
  const published = last?.bound === shown ? last : null;
  const { text, ticked, texts, excluded } = draft ?? published ?? empty;
  const bound = draft?.bound;
  // A heading of the guided form with nothing under it never reaches the student.
  const written = filledText(text, t.templateParts);
  const tooLong = [written, ...texts.values()].some((value) => studentText(value) === undefined);
  const noReason = rows.filter((c) => excluded.has(c.id) && (texts.get(c.id) ?? "").trim() === "").map((c) => c.title);
  const input = inputOf(rubricVersion, marks, ticked, written, rubric, { texts, excluded });
  const verdict = judge(bound, submission.target);
  // Input waits until the submission on screen is confirmed; a started one stays editable.
  const closed = busy || (bound === undefined && shown === undefined);
  /** The first input fixes the submission; a later one keeps it, even after a new submission arrived. */
  const entered = (changes: Partial<Feedback> = {}) => {
    const target = bound === undefined ? shown : bound;
    if (target === undefined) return;
    setFailure(null);
    setDraft({ bound: target, text, ticked, texts, excluded, ...changes });
  };

  const discard = () => {
    dropPublicationDraft(documentId);
    setDraft(null);
    setRestored(false);
    setFailure(null);
  };

  /** The button goes away with the form in place, so the focus moves to the first line to write on. */
  const addTemplate = () => {
    entered({ text: templateOf(t.templateParts) });
    const area = textRef.current;
    const at = t.templateParts[0]!.length + 1;
    requestAnimationFrame(() => { area?.focus(); area?.setSelectionRange(at, at); });
  };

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
      dropPublicationDraft(documentId);
      setDraft(null);
      setRestored(false);
      const beside = confirming.criterionExplanations ?? [];
      setLast({ bound, at: answer.publishedAt, text: confirming.feedback ?? "",
        ticked: new Set(confirming.selectedLevels.map((level) => level.criterionId)),
        texts: new Map(beside.map((e) => [e.criterionId, e.explanation])),
        excluded: new Set(beside.filter((e) => e.notApplicable).map((e) => e.criterionId)) });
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

  const date = published === null ? null : publishedDate(published.at, region);
  return (
    <section aria-label={t.heading}>
      <h3>{t.heading}</h3>
      <p>{t.help}</p>
      {published !== null && <p role="status" data-testid="objava-stanje">{date === null ? t.publishedNoDate : t.published(date)}</p>}
      {published !== null && <p className="note">{t.correctionNote}</p>}
      {restored && draft !== null && <>
        <p role="status">{t.restored}</p>
        <Button type="button" tone="secondary" disabled={busy} onClick={discard}>{t.discard}</Button>
      </>}
      <fieldset>
        <legend>{t.levelsLegend}</legend>
        {marked.size === 0 && <p className="note">{t.noMarks}</p>}
        {rows.map((c) => {
          const level = levelOf.get(c.id);
          return level === undefined || excluded.has(c.id) ? null : <Checkbox key={c.id} label={t.showLevel(c.title, c.levels[level].label)}
            checked={ticked.has(c.id)} disabled={closed} onChange={(event) => entered({ ticked: toggled(ticked, c.id, event.target.checked) })} />;
        })}
      </fieldset>
      {rows.length > 0 && <div role="group" aria-label={t.byCriterion}>
        <h4>{t.byCriterion}</h4>
        {rows.map((c) => {
          const out = excluded.has(c.id);
          return <div key={c.id} className={css.criterion}>
            <Checkbox label={t.notApplicable(c.title)} checked={out} disabled={closed}
              onChange={(event) => entered({ excluded: toggled(excluded, c.id, event.target.checked) })} />
            <TextArea label={out ? t.reasonLabel(c.title) : t.explanationLabel(c.title)} rows={2} value={texts.get(c.id) ?? ""}
              maxLength={STUDENT_TEXT_MAX + 1} disabled={closed}
              onChange={(event) => entered({ texts: new Map(texts).set(c.id, event.target.value) })} />
          </div>;
        })}
      </div>}
      <TextArea ref={textRef} label={t.textLabel} hint={t.textHint} rows={text === "" ? 3 : 9} value={text} maxLength={STUDENT_TEXT_MAX + 1} disabled={closed}
        onChange={(event) => entered({ text: event.target.value })} />
      {text.trim() === "" && <Button type="button" tone="secondary" disabled={closed} onClick={addTemplate}>{t.addTemplate}</Button>}
      {tooLong && <LoadAlert body={t.tooLong(STUDENT_TEXT_MAX)} />}
      {noReason.length > 0 && <p className="note" data-testid="objava-bez-razloga">{t.reasonNeeded(noReason.join(", "))}</p>}
      <Button type="button" disabled={closed || verdict !== "ok" || input === null} onClick={() => { entered(); setConfirming(input); }}>{published === null ? t.publish : t.correct}</Button>
      {busy && <p role="status">{t.working}</p>}
      <div ref={focus.ref} tabIndex={-1}>
        {/* While nothing was entered, the marks above already say why; without a rubric there are none. */}
        {(bound !== undefined || rubric.length === 0) && <SubmissionNotice verdict={verdict} submission={submission} unsure={unsure}
          onContinue={draft === null || shown === undefined ? undefined : () => { setFailure(null); setDraft({ ...draft, bound: shown }); }} />}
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
          {(confirming.criterionExplanations?.length ?? 0) > 0 && <ul data-testid="objava-po-kriteriju">
            {confirming.criterionExplanations!.map((e) => <li key={e.criterionId} className={css.text}>
              {`${titleOf.get(e.criterionId) ?? ""}${e.notApplicable ? ` (${t.confirmNotApplicable})` : ""}: ${e.explanation}`}
            </li>)}
          </ul>}
          {confirming.unassessedConfirmed === true && <p data-testid="objava-neocijenjeni">
            {t.confirmUnassessed(unassessed(rubric, confirming).join(", "))}
          </p>}
          <p>{t.confirmText}</p>
          <p data-testid="objava-tekst" className={css.text}>{confirming.feedback ?? t.confirmNoText}</p>
        </>}
      </Dialog>
    </section>
  );
}
