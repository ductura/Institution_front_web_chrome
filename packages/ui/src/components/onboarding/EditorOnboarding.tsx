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
  const dialog = mode === "help";

  // NF2-P20: focus goes to the heading when the guide is asked for; the notice that comes by itself
  // never takes the keyboard from the student (EDF-2, P3).
  useEffect(() => {
    if (mode === "help" || expanded) heading.current?.focus();
  }, [mode, expanded]);

  // The notice never has focus, so Esc pressed with nothing focused (on the page itself) dismisses it too.
  // Esc inside the text, a menu or a dialog stays theirs.
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!notice) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (target !== document.body && target !== document.documentElement && target !== document) return;
      closeRef.current("dismiss");
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [notice]);

  function close(how: "finish" | "skip" | "dismiss") {
    setStep(0);
    setExpanded(false);
    onClose(how);
  }

  // Prototype nf2.js 311: the guide names itself in the muted line and puts the focus on the step's title.
  const line = <><span>{t.duration}</span>{" "}<span>{t.title}</span>{" "}<span>{progress}</span></>;
  return <>
    <div aria-live="polite" aria-atomic="true" className={styles.announcement} lang={locale}>
      {mode && (notice ? `${t.title}. ${t.notice}` : `${step === 0 ? `${t.title}. ${t.duration}. ` : ""}${progress}. ${title}. ${description}`)}
    </div>
    {mode && <section className={notice ? `${styles.guide} ${styles.notice}` : styles.guide} data-editor-onboarding={notice ? "notice" : "guide"} lang={locale} aria-labelledby={notice ? id : undefined} aria-label={notice ? undefined : t.title}
      /* Prototype #dlg .dialog: the guide asked for is a modal dialog, so Tab stays inside it. */
      role={dialog ? "dialog" : undefined} aria-modal={dialog || undefined} onKeyDown={(event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        close("dismiss");
      }
      if (event.key === "Tab" && dialog) {
        const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
        const edge = event.shiftKey ? buttons[0] : buttons[buttons.length - 1];
        if (event.target === edge || (event.shiftKey && event.target === heading.current)) {
          event.preventDefault();
          (event.shiftKey ? buttons[buttons.length - 1] : buttons[0])?.focus();
        }
      }
    }}>
      {notice ? <>
        <h2 id={id}>{t.title}</h2>
        <p>{t.notice}</p>
        <div className={styles.actions}>
          <Button onClick={() => (onExpand ? onExpand() : setExpanded(true))}>{t.show}</Button>
          <Button tone="quiet" onClick={() => close("skip")}>{t.skip}</Button>
        </div>
      </> : <>
        <p className={styles.muted}>{line}</p>
        <h3 ref={heading} tabIndex={-1}>{title}</h3>
        <p>{description}</p>
        <div className={styles.foot}>
          {step > 0 && <Button tone="secondary" onClick={() => {
            if (step === 1) next.current?.focus();
            setStep(step - 1);
          }}>
            {t.previous}
          </Button>}
          <Button tone="secondary" onClick={() => close("skip")}>{t.skip}</Button>
          <Button ref={next} onClick={last ? () => close("finish") : () => setStep(step + 1)}>{last ? t.finish : t.next}</Button>
        </div>
      </>}
    </section>}
  </>;
}
