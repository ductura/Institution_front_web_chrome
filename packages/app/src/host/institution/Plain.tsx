"use client";

import { Button } from "@ductura/ui";
import { useId, type ReactNode } from "react";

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
