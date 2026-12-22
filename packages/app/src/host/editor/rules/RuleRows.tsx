"use client";

// ED-PARITET-STUDENT: the rows of "Zahtjevi rada" (sample: ruleRows, details, sourceLink). Drawing only.
import type { ReactNode } from "react";

import styles from "./Rules.module.css";

export const Rows = ({ children }: { children: ReactNode }) => <ul className={styles.rows}>{children}</ul>;

/** A label with its small line on the left, the value on the right. */
export function ValueRow({ label, small, value, ...data }: {
  label: string; small?: string; value?: string; "data-rule-status"?: string; "data-rule-line"?: string; "data-line-state"?: string; "data-lekta-result"?: string;
}) {
  return (
    <li className={styles.row} {...data}>
      <span>{label}{small ? <small className={styles.small}>{small}</small> : null}</span>
      {value ? <b>{value}</b> : null}
    </li>
  );
}

export function TickRow({ label, small, checked, disabled, onChange }: { label: string; small?: string; checked: boolean; disabled: boolean; onChange: () => void }) {
  return (
    <li>
      <label className={styles.row}>
        <input type="checkbox" checked={checked} disabled={disabled} onChange={onChange} />
        <span>{label}{small ? <small className={styles.small}>{small}</small> : null}</span>
      </label>
    </li>
  );
}

export const More = ({ summary, open, children }: { summary: string; open?: boolean; children: ReactNode }) => (
  <details className={styles.more} open={open}><summary>{summary}</summary>{children}</details>
);

export const Muted = ({ children }: { children: ReactNode }) => <p className={styles.muted}>{children}</p>;
