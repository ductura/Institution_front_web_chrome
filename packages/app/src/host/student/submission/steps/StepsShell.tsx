"use client";

// WEB-2106 (S: E-8, E-9) and VIZ-S4: what the steps of the submission share in the prototype: the frame
// (Flow.tsx) and the panel for a work not started, a work
// submitted and a work whose state cannot be read (Ductura_student.html, `bar()`, `page()`, `panel()`).
import type { ReactNode } from "react";

import { LoadAlert } from "../../../states/States";
import look from "../../look/look.module.css";
import { cx, FlowFrame, FlowLoading, FlowNote, FlowStep, type StepNumber } from "./Flow";
import { stepPanelOf, type StepKind, type StepWork } from "./model";
import StepLink from "./StepLink";
import { useStepsWords } from "./words";

export type StepsShellProps = {
  readonly step: StepKind;
  readonly work: StepWork;
  /** Where "Natrag na rad", "Otvori radni prostor" and "Otvori potvrdu o predaji" lead (the host adds its base). */
  readonly workHref: string;
  readonly receiptHref: string;
  /** "5. 11. 2026. u 21:14", when the server names the request time of a submitted work. */
  readonly requestedAt?: string | null;
  readonly onRetry: () => void;
  /** The ordinary step, shown when the work is open for it. */
  readonly children: ReactNode;
  /** The word after the path in the bar for the ordinary step ("Izjava", "Prije predaje"). */
  readonly label: string;
  /** NF-3 PR-16: the teacher's request for revision, after the ordinary step. */
  readonly revision?: ReactNode;
  /** NF-3 PR-14: what follows the panel of a submitted work (the note beside the declaration). */
  readonly submittedExtra?: ReactNode;
};

const NUMBER: Record<StepKind, StepNumber> = { declaration: 2, beforeSubmit: 3, submit: 4 };

/** The frame while the work is read: the bar without a path and the loading lines (prototype `ucitavanje`). */
export function StepsLoading({ title, message, workHref, label, current }: { title: string; message: string; workHref: string; label: string; current?: StepNumber }) {
  return (
    <FlowFrame workHref={workHref} course="" title="" label={label}>
      <FlowLoading title={title} message={message} current={current} />
    </FlowFrame>
  );
}

export default function StepsShell({ step, work, workHref, receiptHref, requestedAt, onRetry, children, label, revision, submittedExtra }: StepsShellProps) {
  const panel = stepPanelOf(work);
  const words = useStepsWords();
  const path = work.kind === "ready" ? { course: work.course, title: work.title } : { course: "", title: "" };
  // Only the label of the ordinary step is the step's own; the other panels are "Predaja" in the prototype.
  if (panel.kind === "normal") return <FlowFrame workHref={workHref} {...path} label={label}>{children}{revision}</FlowFrame>;
  return (
    <FlowFrame workHref={workHref} {...path} label={words?.panelLabel ?? ""}>
      {words && panel.kind === "error" && (
        <FlowStep title={words.panelTitle} current={NUMBER[step]}>
          <FlowNote><LoadAlert body={words.workError} retry={{ label: words.retry, onRetry }} /></FlowNote>
        </FlowStep>
      )}
      {words && panel.kind === "notStarted" && (
        <FlowStep title={words.panelTitle} current={1}>
          <FlowNote>
            <p>{words.notStarted}</p>
            <StepLink className={cx(look.btn, look.main)} href={workHref}>{words.openWorkspace}</StepLink>
          </FlowNote>
        </FlowStep>
      )}
      {words && panel.kind === "submitted" && (
        <FlowStep title={words.panelTitle} current={5}>
          <FlowNote>
            <p>
              {requestedAt ? words.alreadyRequestedAt.replace("{when}", words.when(requestedAt)) : words.alreadyRequested}
              {step === "declaration" ? ` ${words.declarationSubmitted}` : ""}
            </p>
            <StepLink className={cx(look.btn, look.main)} href={receiptHref}>{words.openReceipt}</StepLink>
          </FlowNote>
        </FlowStep>
      )}
      {panel.kind === "submitted" && submittedExtra}
    </FlowFrame>
  );
}
