"use client";

import { useEffect, useId, useRef, useState } from "react";

import { Button } from "../Button";
import { onboardingEn } from "./messages.en";
import { onboardingHr } from "./messages.hr";
import styles from "./EditorOnboarding.module.css";

export const editorOnboardingMessages = { hr: onboardingHr, en: onboardingEn };

type Props = {
  locale: keyof typeof editorOnboardingMessages;
  /** "automatic": the first visit gets a short notice only (EDF-2, P3); "help": the whole guide. */
  mode: "automatic" | "help" | null;
  /** How it was closed: "finish" and "skip" mark the guide seen for the host, "dismiss" (Esc) does not. */
  onClose: (how: "finish" | "skip" | "dismiss") => void;
  /** "Pokaži vodič" on the notice; without it the guide opens in place. */
  onExpand?: () => void;
};

export function EditorOnboarding({ locale, mode, onClose, onExpand }: Props) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const [step, setStep] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const t = editorOnboardingMessages[locale];
  const [title, description] = t.steps[step] ?? t.steps[0];
  const last = step === t.steps.length - 1;
  const progress = t.progress.replace("{step}", String(step + 1)).replace("{total}", String(t.steps.length));
  const notice = mode === "automatic" && !expanded;

  // NF2-P20: focus goes to the heading when the guide is asked for; the notice that comes by itself
  // never takes the keyboard from the student (EDF-2, P3).
  useEffect(() => {
    if (mode === "help" || expanded) heading.current?.focus();
  }, [mode, expanded]);

  function close(how: "finish" | "skip" | "dismiss") {
    setStep(0);
    setExpanded(false);
    onClose(how);
  }

  return <>
    <div aria-live="polite" aria-atomic="true" className={styles.announcement} lang={locale}>
      {mode && (notice ? `${t.title}. ${t.notice}` : `${step === 0 ? `${t.title}. ${t.duration}. ` : ""}${progress}. ${title}. ${description}`)}
    </div>
    {mode && <section className={notice ? `${styles.guide} ${styles.notice}` : styles.guide} lang={locale} aria-labelledby={id} onKeyDown={(event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        close("dismiss");
      }
    }}>
      <h2 id={id} ref={heading} tabIndex={-1}>{t.title}</h2>
      {notice ? <>
        <p>{t.notice}</p>
        <div className={styles.actions}>
          <Button onClick={() => (onExpand ? onExpand() : setExpanded(true))}>{t.show}</Button>
          <Button tone="quiet" onClick={() => close("skip")}>{t.skip}</Button>
        </div>
      </> : <>
        <p>{t.duration} · {progress}</p>
        <h3>{title}</h3>
        <p>{description}</p>
        <div className={styles.actions}>
          <Button tone="quiet" disabled={step === 0} onClick={() => {
            if (step === 1) next.current?.focus();
            setStep(step - 1);
          }}>
            {t.previous}
          </Button>
          <Button ref={next} onClick={last ? () => close("finish") : () => setStep(step + 1)}>{last ? t.finish : t.next}</Button>
          <Button tone="quiet" onClick={() => close("skip")}>{t.skip}</Button>
        </div>
      </>}
    </section>}
  </>;
}
