"use client";

import { useId, useState, type ReactNode } from "react";

import panel from "./InstitutionPanels.module.css";
import styles from "./ToolRow.module.css";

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
  /** Called each time the form opens, for what is read only then. */
  readonly onOpen?: () => void;
};

/** One line whose form opens under it on request, with the same chevron as the course row above it. The caller holds what was typed, so closing the form loses nothing. */
export function ToolRow({ label, heading, note, toggle, toggleFor, form, formLabel, children, onOpen }: ToolRowProps) {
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
        <button type="button" className={panel.toggle} aria-label={`${toggle}, ${toggleFor}`} aria-expanded={open} aria-controls={shown ? id : undefined}
          onClick={() => { if (!open) onOpen?.(); setOpen(!open); }}>{toggle}</button>
      )}
      {shown ? <Form id={id} className={styles.form} aria-label={formLabel}>{form}</Form> : null}
      {children}
    </section>
  );
}

/** The same line with an action that leads elsewhere, such as a dialog. */
export function ActionRow({ label, heading, note, action }: {
  readonly label: string; readonly heading: string; readonly note?: ReactNode; readonly action: ReactNode;
}) {
  return (
    <section className={styles.tool} aria-label={label}>
      <div className={styles.text}><h3>{heading}</h3>{note}</div>
      {action}
    </section>
  );
}
