"use client";

import { useEffect, useId, useRef, useState } from "react";

import { OglButton, OglModal, oglStyles } from "../../../../../../src/components/editor/ogl-modal/OglModal";
import { GuidanceEntry } from "./GuidanceEntry";
import { practiceHr as t } from "./guidance.messages.hr";

// EF-36. Deliberately receives neither the editor nor an assistant connection.
// Unmounting on a change of assignment or permissions also discards the attempt.
export function CounterexampleEntry() {
  const [open, setOpen] = useState(false);
  return <>
    <GuidanceEntry id="counterexample" title={t.title} icon="Lightbulb" onClick={() => setOpen(true)} />
    {open && <CounterexampleDialog onClose={() => setOpen(false)} />}
  </>;
}

function CounterexampleDialog({ onClose }: { onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const [sentence, setSentence] = useState(-1);
  const [choice, setChoice] = useState(-1);
  const step = t.steps[index];
  const found = step?.target === sentence;
  const solved = step?.answer === choice;
  const questionId = useId();
  const passage = useRef<HTMLElement>(null);
  const focus = useRef<HTMLHeadingElement>(null);
  const nextButton = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (solved) nextButton.current?.querySelector("button")?.focus();
    else if (found || !step) focus.current?.focus();
    else passage.current?.focus();
  }, [step, found, solved]);

  function go(next: number) {
    setIndex(next);
    setSentence(-1);
    setChoice(-1);
  }

  return <OglModal title={t.title} size="compare" onClose={onClose}>
    <p className={oglStyles.muted}>{t.intro}</p>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 22rem), 1fr))", gap: "1rem" }}>
      <section ref={passage} tabIndex={-1} aria-describedby={step && !found ? questionId : undefined}>
        <h3>{t.heading}</h3>
        {t.sentences.map(([text], i) => {
          const fixed = t.steps.slice(0, index).find((item) => item.target === i);
          if (fixed) return <strong key={i} style={{ color: "var(--accent)" }}>{fixed.repair} </strong>;
          if (!step || found) return i === sentence ? <mark key={i}>{text} </mark> : <span key={i}>{text} </span>;
          return <OglButton key={i} kind="quiet" style={{ textAlign: "start" }} aria-pressed={sentence === i}
            onClick={() => setSentence(i)}>{text}</OglButton>;
        })}
      </section>
      <section aria-live="polite">
        {step ? <>
          <span>{t.progress(index + 1, t.steps.length)}</span>
          <h3 id={questionId} tabIndex={-1} ref={focus}>{found ? t.how : step.question}</h3>
          {found ? <>
            <p>{step.why}</p>
            <div style={{ display: "grid", gap: "0.5rem" }}>
              {step.choices.map(([label], i) => <OglButton key={i} kind="soft" aria-pressed={choice === i}
                disabled={solved} onClick={() => setChoice(i)}>{label}</OglButton>)}
            </div>
            <p>{step.choices[choice]?.[1]}</p>
            {solved && <div ref={nextButton}><OglButton kind="primary" onClick={() => go(index + 1)}>
              {index + 1 === t.steps.length ? t.finish : t.next}
            </OglButton></div>}
          </> : <>
            <p>{sentence < 0 ? t.pick : `${t.sentences[sentence]?.[1]} ${t.retry}`}</p>
            <OglButton kind="quiet" onClick={() => setSentence(step.target)}>{t.hint}</OglButton>
          </>}
        </> : <>
          <h3 tabIndex={-1} ref={focus}>{t.done}</h3>
          <ul>{t.steps.map(({ tip }) => <li key={tip}>{tip}</li>)}</ul>
          <OglButton kind="primary" onClick={onClose}>{t.back}</OglButton>
          <OglButton kind="quiet" onClick={() => go(0)}>{t.repeat}</OglButton>
        </>}
      </section>
    </div>
  </OglModal>;
}
