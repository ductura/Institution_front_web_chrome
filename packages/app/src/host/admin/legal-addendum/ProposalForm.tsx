"use client";

import { Button, Dialog, FieldGrid, Select, SummaryList, TextArea, TextField } from "@ductura/ui";
import { useEffect, useRef, useState, type ReactNode } from "react";

import styles from "./addendum.module.css";
import { useAddendumDates } from "./dates";
import { legalAddendumMessages as t } from "./messages.hr";
import { characters, LANGUAGES, MAX_CHARACTERS, proposalOf, type Draft, type DraftProblems, type Proposal } from "./model";

export const fill = (text: string, values: Record<string, string>) =>
  Object.entries(values).reduce((result, [key, value]) => result.replace(`{${key}}`, value), text);

type Props = {
  draft: Draft;
  onDraft: (draft: Draft) => void;
  /** A proposal in the chosen language already waits: a warning ahead of the server's 409. */
  waiting: boolean;
  /** Sends the proposal; the parent keeps the draft unless the server recorded it. */
  onSend: (proposal: Proposal) => Promise<void>;
  /** Closes the form; what was written waits in the parent. */
  onClose: () => void;
  /** Why the last attempt failed, next to the button. */
  children?: ReactNode;
};

/** The form of a new proposal: checked first, sent only after the confirmation. */
export default function ProposalForm({ draft, onDraft, waiting, onSend, onClose, children }: Props) {
  const { day } = useAddendumDates();
  const [problems, setProblems] = useState<DraftProblems>({});
  const [asked, setAsked] = useState<Proposal | null>(null);
  const [busy, setBusy] = useState(false);
  const section = useRef<HTMLElement>(null);
  useEffect(() => section.current?.querySelector("select")?.focus(), []);
  const change = (part: Partial<Draft>) => {
    onDraft({ ...draft, ...part });
    setProblems((now) => {
      const next = { ...now };
      for (const key of Object.keys(part) as (keyof Draft)[]) delete next[key];
      return next;
    });
  };
  const review = () => {
    const result = proposalOf(draft);
    setProblems("problems" in result ? result.problems : {});
    if ("proposal" in result) setAsked(result.proposal);
  };
  const send = async () => {
    if (asked === null) return;
    // The confirmation closes first: the second factor may ask in a dialog of its own.
    setAsked(null);
    setBusy(true);
    await onSend(asked);
    setBusy(false);
  };
  const size = { count: String(characters(draft.content)), max: String(MAX_CHARACTERS) };
  const textError = problems.content && fill(problems.content === "required" ? t.textRequired : t.textTooLong, size);

  return (
    <section ref={section} className={styles.form} aria-label={t.formTitle}>
      <h2 className={styles.heading}>{t.formTitle}</h2>
      <p className={styles.note}>{t.formNote}</p>
      <FieldGrid>
        <Select label={t.fieldLanguage} placeholder={t.languagePlaceholder} value={draft.language ?? ""} disabled={busy}
          options={LANGUAGES.map((value) => ({ value, label: t.language[value] }))} error={problems.language && t.languageRequired}
          onChange={(event) => change({ language: LANGUAGES.find((value) => value === event.target.value) ?? null })} />
        <TextField type="date" label={t.fieldDate} hint={t.dateHint} value={draft.day} disabled={busy} error={problems.day && t.dateRequired}
          onChange={(event) => change({ day: event.target.value })} />
      </FieldGrid>
      {waiting && <p className={styles.note} role="status">{t.languageWaiting}</p>}
      <TextArea label={t.fieldText} rows={6} hint={fill(t.textHint, size)} value={draft.content} disabled={busy} error={textError || undefined}
        onChange={(event) => change({ content: event.target.value })} />
      {children}
      <div className={styles.actions}>
        {/* One gold button at a time: the confirmation takes it over while it is open. */}
        <Button tone={asked ? "secondary" : "primary"} busy={busy} onClick={review}>{t.review}</Button>
        <Button tone="quiet" className={styles.quiet} disabled={busy} onClick={onClose}>{t.close}</Button>
      </div>
      {asked && (
        <Dialog open title={t.confirmTitle} onClose={() => setAsked(null)}
          actions={<>
            <Button tone="quiet" className={styles.quiet} onClick={() => setAsked(null)}>{t.cancel}</Button>
            <Button tone="primary" onClick={() => void send()}>{t.confirm}</Button>
          </>}>
          <p>{t.confirmBody}</p>
          <div className={styles.summary}>
            <SummaryList rows={[
              { id: "language", label: t.fieldLanguage, value: t.language[asked.language] },
              { id: "day", label: t.fieldDate, value: day(asked.effectiveAt) },
              { id: "length", label: t.sumLength, value: fill(t.sumLengthValue, size) },
            ]} />
          </div>
        </Dialog>
      )}
    </section>
  );
}
