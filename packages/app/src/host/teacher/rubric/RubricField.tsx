"use client";

import { Checkbox, FormSection as Section, LinkArrow, TextArea, TextField } from "@ductura/ui";
import { useCallback, useRef, useState } from "react";

import { createApi } from "@/client/api";

import { rubricFormHr as t } from "./messages.hr";
import type { Call } from "./port";
import { RubricTake } from "./RubricTake";
import { RubricTemplateTake } from "./RubricTemplateTake";
import {
  addCriterion, LEVEL_COUNT, MAX_CRITERIA, MAX_DESCRIPTOR, MAX_LABEL, MAX_TITLE, removeCriterion, setLevel, setTitle,
  setPoint, setPointsOn, setWeight, setWeightsOn, usesPoints, usesWeights, type Rubric, type RubricErrors,
} from "./rubric-model";
import styles from "./rubric.module.css";

const message = (kind: "required" | "too-long" | "range" | undefined, max: number) =>
  kind === undefined ? {} : { error: kind === "required" ? t.required : t.tooLong(max) };
const numberMessage = (kind: "required" | "too-long" | "range" | undefined, range: string) =>
  kind === undefined ? {} : { error: kind === "required" ? t.required : range };

/** The assignment form's rubric section: controlled, it only reports the edited list; saving is the form's step after publishing. */
export function RubricField({ value, onChange, errors, exceptAssignmentId, client, onTakingChange, scaleHidden = false }: {
  value: Rubric; onChange: (next: Rubric) => void; errors?: RubricErrors;
  /** The assignment being edited, left out of the "take over" list. */
  exceptAssignmentId?: string; client?: Call;
  /** True while "take over" is reading another rubric; saving must wait for it. */
  onTakingChange?: (taking: boolean) => void;
  /** The stored weights and points were not read: they are neither shown nor changed. */
  scaleHidden?: boolean;
}) {
  const weights = !scaleHidden && usesWeights(value), points = !scaleHidden && usesPoints(value);
  const fields = errors?.fields ?? {};
  // Levels whose description the teacher asked for; one with text is shown anyway.
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const [taking, setTaking] = useState(false);
  const takingChanged = useCallback((now: boolean) => { setTaking(now); onTakingChange?.(now); }, [onTakingChange]);
  // One client per mount, made only when the teacher asks for the source list (it needs the browser).
  const made = useRef<Call | null>(null);
  const call = (): Call => client ?? (made.current ??= createApi());
  return (
    <Section id="zs-rubric" title={t.heading}>
      <p className="note">{t.note}</p>
      <RubricTemplateTake replaces={value.length > 0} disabled={taking} onTake={onChange} />
      <RubricTake call={call} exceptAssignmentId={exceptAssignmentId} onTake={onChange} onBusyChange={takingChanged} />
      {value.length === 0 && <p className="meta">{t.empty}</p>}
      {value.length > 0 && !scaleHidden && (
        <div>
          <Checkbox label={t.useWeights} checked={weights} onChange={(event) => onChange(setWeightsOn(value, event.target.checked))} />
          <Checkbox label={t.usePoints} checked={points} onChange={(event) => onChange(setPointsOn(value, event.target.checked))} />
          <p className="meta">{weights || points ? t.scaleNote : t.wordsOnly}</p>
        </div>
      )}
      {value.map((criterion, i) => (
        <fieldset key={criterion.id} className="card">
          <legend>{t.criterion(i + 1)}</legend>
          <TextField label={t.title} value={criterion.title} maxLength={MAX_TITLE} autoComplete="off"
            {...message(fields[`${i}.title`], MAX_TITLE)} onChange={(event) => onChange(setTitle(value, i, event.target.value))} />
          {weights && <TextField label={t.weight} aria-label={`${t.weight} (${t.criterion(i + 1)})`} inputMode="numeric" value={criterion.weight ?? ""} autoComplete="off"
            {...numberMessage(fields[`${i}.weight`], t.weightRange)} onChange={(event) => onChange(setWeight(value, i, event.target.value))} />}
          {Array.from({ length: LEVEL_COUNT }, (_, j) => {
            // The whole name is for a screen reader; on the screen the criterion's frame and the level say enough.
            const of = `(${t.criterion(i + 1)}, ${t.level(j + 1)})`;
            const key = `${criterion.id}-${j}`;
            const { descriptor } = criterion.levels[j]!;
            return (
              <div key={j} className={styles.level}>
                <TextField label={t.level(j + 1)} aria-label={`${t.label} ${of}`} value={criterion.levels[j]!.label} maxLength={MAX_LABEL} autoComplete="off"
                  {...message(fields[`${i}.label${j}`], MAX_LABEL)} onChange={(event) => onChange(setLevel(value, i, j, { label: event.target.value }))} />
                {points && <TextField label={t.points} aria-label={`${t.points} ${of}`} inputMode="decimal" value={criterion.points?.[j] ?? ""} autoComplete="off"
                  {...numberMessage(fields[`${i}.point${j}`], t.pointsRange)} onChange={(event) => onChange(setPoint(value, i, j, event.target.value))} />}
                {descriptor !== "" || opened.has(key) || fields[`${i}.descriptor${j}`] !== undefined
                  ? <TextArea label={t.descriptor} aria-label={`${t.descriptor} ${of}`} rows={2} value={descriptor} maxLength={MAX_DESCRIPTOR} autoFocus={opened.has(key)}
                    {...message(fields[`${i}.descriptor${j}`], MAX_DESCRIPTOR)} onChange={(event) => onChange(setLevel(value, i, j, { descriptor: event.target.value }))} />
                  : <button type="button" className={styles.action} aria-label={`${t.addDescriptor} ${of}`} onClick={() => setOpened((now) => new Set(now).add(key))}>{t.addDescriptor}</button>}
              </div>
            );
          })}
          <button type="button" className={styles.action} onClick={() => onChange(removeCriterion(value, i))}>{t.remove(i + 1)}</button>
        </fieldset>
      ))}
      <div><button type="button" className={styles.action} disabled={value.length >= MAX_CRITERIA} onClick={() => onChange(addCriterion(value))}>{t.add}<LinkArrow /></button></div>
      {value.length >= MAX_CRITERIA && <p className="meta">{t.limit}</p>}
    </Section>
  );
}
