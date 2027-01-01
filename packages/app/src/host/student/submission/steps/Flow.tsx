"use client";

// The frame of the submission, in the look of the student's pages: a slim bar with the way back and the path,
// then the same header on every step (the five steps as one line, the serif title) and the step itself.
// These pages stand outside the shell, so the frame also draws the page's ground and its width.
import { StepLoading } from "@ductura/ui";
import { useRouter } from "next/navigation";
import { createContext, use, type ReactNode } from "react";

import { courseSlot } from "../../home/desk";
import { ICONS } from "../../look/Look";
import look from "../../look/look.module.css";
import styles from "./flow.module.css";
import { stepsText } from "./messages.hr";
import { useStepsWords, type StepsWords } from "./words";

export const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");

export type StepNumber = 1 | 2 | 3 | 4 | 5;

type FlowWork = { readonly course: string; readonly title: string };
const Work = createContext<FlowWork>({ course: "", title: "" });
/** The work the frame stands for, for the sheet of paper beside a step. */
export const useFlowWork = (): FlowWork => use(Work);

export type FlowFrameProps = {
  /** Where "Natrag na rad" leads. */
  readonly workHref: string;
  readonly course: string;
  readonly title: string;
  /** The step's name at the end of the path. */
  readonly label: string;
  readonly children: ReactNode;
};

export function FlowFrame({ workHref, course, title, label, children }: FlowFrameProps) {
  const router = useRouter();
  const frame = useStepsWords()?.frame;
  // The hosts name the step in Croatian; a name the line of steps knows is shown in the interface language.
  const step = stepsText.frame.steps.findIndex((name) => name === label);
  const name = step < 0 ? label : frame?.steps[step];
  return (
    <div className={styles.flow}><div className={look.root}>
      <header className={styles.bar}>
        <a className={look.back} href={workHref} onClick={(event) => { event.preventDefault(); router.push(workHref); }}>{ICONS.back}{frame?.backToWork}</a>
        {/* While the work is read there is no title yet, so there is no path either. */}
        {title !== "" && frame !== undefined && (
          <p className={styles.path} aria-label={frame.pathLabel}>
            {course !== "" && <><b data-slot={courseSlot(course)}>{course}</b>{frame.separator}</>}{title}{`${frame.separator}${name}`}
          </p>
        )}
      </header>
      <main className={styles.page} id="sadrzaj" tabIndex={-1}><Work value={{ course, title }}>{children}</Work></main>
    </div></div>
  );
}

/** The five steps, read only: a submission goes on by its own buttons, never by a click on the line. */
function Steps({ current, frame }: { current: StepNumber; frame: StepsWords["frame"] }) {
  return (
    <ol className={styles.steps} aria-label={frame.stepsLabel}>
      {frame.steps.map((label, index) => (
        <li key={label} aria-current={index + 1 === current ? "step" : undefined} data-done={index + 1 < current || undefined}>
          <span>{index + 1}</span>{` ${label}`}
        </li>
      ))}
    </ol>
  );
}

export type FlowStepProps = {
  readonly title: ReactNode;
  /** Which of the five steps this is; none while that is not known. */
  readonly current?: StepNumber;
  /** One quiet line under the title. */
  readonly sub?: ReactNode;
  /** The deadline's or the work's short word beside the title. */
  readonly tag?: ReactNode;
  readonly busy?: boolean;
  readonly children?: ReactNode;
};

/** One step: the line of steps, the title with its quiet line, and what the step holds. */
export function FlowStep({ title, current, sub, tag, busy = false, children }: FlowStepProps) {
  const frame = useStepsWords()?.frame;
  return (
    <section className={cx(look.mz, styles.step)} aria-labelledby="sb-h" aria-busy={busy || undefined}>
      {current !== undefined && frame !== undefined && <Steps current={current} frame={frame} />}
      <header>
        <div>
          <h1 id="sb-h">{title}</h1>
          {sub === undefined || sub === null ? null : <p className={look.quiet}>{sub}</p>}
        </div>
        {tag ? <span className={styles.tag}>{tag}</span> : null}
      </header>
      {children}
    </section>
  );
}

/** The step's two sides: the paper on the left, what there is to do on the right. `work`: on a phone the paper comes last. */
export const FlowDuo = ({ paper, work = false, children }: { paper: ReactNode; work?: boolean; children: ReactNode }) => (
  <div className={styles.duo} data-work={work || undefined}><div className={styles.left}>{paper}</div><div className={styles.side}>{children}</div></div>
);

/** The buttons of a step: back on the left, the one main button on the right. */
export const FlowFoot = ({ children }: { children: ReactNode }) => <div className={styles.foot}>{children}</div>;

/** What a step says when there is nothing to do on it yet: one narrow column under the title. */
export const FlowNote = ({ children }: { children: ReactNode }) => <div className={styles.lone}>{children}</div>;

export type FlowPartProps = {
  readonly id: string;
  readonly title: ReactNode;
  readonly tag?: ReactNode;
  readonly busy?: boolean;
  readonly children?: ReactNode;
};

/** A part of the page with its own title: a hairline above, no frame. */
export function FlowPart({ id, title, tag, busy = false, children }: FlowPartProps) {
  return (
    <section className={cx(look.mz, styles.part)} aria-labelledby={id} aria-busy={busy || undefined}>
      <div className={styles.partHead}><h2 id={id}>{title}</h2>{tag ? <span className={styles.tag}>{tag}</span> : null}</div>
      {children}
    </section>
  );
}

/** The frame while the work is read. */
export function FlowLoading({ title, message, current }: { title: string; message: string; current?: StepNumber }) {
  return <FlowStep title={title} current={current} busy><FlowNote><StepLoading message={message} /></FlowNote></FlowStep>;
}
