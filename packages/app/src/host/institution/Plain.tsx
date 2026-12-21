"use client";

import { Button } from "@ductura/ui";
import { useId, useState, type ReactNode } from "react";

import styles from "./Plain.module.css";

type SectionProps = { readonly title: string; readonly busy?: boolean; readonly children?: ReactNode };

/** A heading and its content straight on the page: no card, frame or glass. */
export function PlainSection({ title, busy = false, children }: SectionProps) {
  const id = useId();
  return (
    <section className={styles.section} aria-labelledby={id} aria-busy={busy || undefined}>
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  );
}

type FailedProps = { readonly title: string; readonly message: string; readonly retry: () => void; readonly retryLabel: string };

export function PlainFailed({ title, message, retry, retryLabel }: FailedProps) {
  return (
    <PlainSection title={title}>
      <p role="alert">{message}</p>
      <Button tone="secondary" onClick={retry}>{retryLabel}</Button>
    </PlainSection>
  );
}

type ToolRowProps = {
  /** The accessible name of the row. */
  readonly label: string;
  readonly heading: string;
  /** Quiet lines under the heading. */
  readonly note?: ReactNode;
  /** The button that opens the form, and the thing it belongs to for a screen reader. */
  readonly toggle: string;
  readonly toggleFor: string;
  /** The form; null leaves the row without its button. */
  readonly form: ReactNode;
  /** Names the form as a region of its own when the row holds more than the form. */
  readonly formLabel?: string;
  /** What stays whether or not the form is open: a refusal, a dialog. */
  readonly children?: ReactNode;
};

/** One line whose form opens under it on request. The caller holds what was typed, so closing the form loses nothing. */
export function ToolRow({ label, heading, note, toggle, toggleFor, form, formLabel, children }: ToolRowProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const shown = open && form !== null;
  const Form = formLabel === undefined ? "div" : "section";
  return (
    <section className={styles.tool} aria-label={label}>
      <div className={styles.text}>
        <h3>{heading}</h3>
        {note}
      </div>
      {form === null ? null : (
        <Button tone="secondary" size="small" aria-label={`${toggle}, ${toggleFor}`} aria-expanded={open} aria-controls={shown ? id : undefined}
          onClick={() => setOpen((was) => !was)}>{toggle}</Button>
      )}
      {shown ? <Form id={id} className={styles.form} aria-label={formLabel}>{form}</Form> : null}
      {children}
    </section>
  );
}
