"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import { useRegion } from "../../settings/region/use-region";
import { ListSkeleton } from "../../states/ListSkeleton";
import { LoadAlert } from "../../states/States";
import { addStep, MAX_STEP_LENGTH, MAX_STEPS } from "../home/plan";
import { changePlan, planSnapshot, refreshPlan, serverPlanSnapshot, subscribePlan } from "../home/plan-store";
import look from "../look/look.module.css";
import sheet from "../sheet/sheet.module.css";
import { interviewMessages as text } from "./messages.hr";
import { shownDate } from "./model";
import type { AgreementsRead, InterviewPort } from "./port";
import styles from "./Interview.module.css";

/** Each line of an agreement is one step, cut to what a step of "Moj plan" holds; a list mark is left out. */
export function stepsOfAgreement(agreed: string): string[] {
  const lines = agreed.split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•]|\d{1,2}[.)](?=\s+\D))\s*/, "").trim().slice(0, MAX_STEP_LENGTH).trim());
  return [...new Set(lines.filter((line) => line !== ""))];
}

/** What was agreed in the consultations' minutes, each line added to the student's own plan on request. */
export default function Agreements({ read, documentId, assignmentId, held, onSignedOut }: {
  read: NonNullable<InterviewPort["agreements"]>; documentId: string; assignmentId: string;
  /** Before the talk an empty section is not drawn. */
  held: boolean; onSignedOut?: () => void;
}) {
  const region = useRegion("hr");
  const [list, setList] = useState<AgreementsRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const subscribe = useCallback((listener: () => void) => subscribePlan(assignmentId, listener), [assignmentId]);
  const plan = useSyncExternalStore(subscribe, () => planSnapshot(assignmentId), serverPlanSnapshot);

  useEffect(() => {
    let active = true;
    void read(documentId).then((next) => { if (active) setList(next); }).catch(() => { if (active) setList({ kind: "unavailable" }); });
    return () => { active = false; };
  }, [read, documentId, attempt]);

  useEffect(() => { if (list?.kind === "signedOut") onSignedOut?.(); }, [list, onSignedOut]);

  if (list?.kind === "ready" && list.items.length === 0 && !held) return null;
  const retry = () => { setList(null); setAttempt((n) => n + 1); };
  const planned = new Set(plan.steps.map((step) => step.text));
  const usable = plan.status === "ready" || plan.status === "unsaved";
  const full = plan.steps.length >= MAX_STEPS;

  return (
    <section className={styles.agreed}>
      <h2 className={styles.head}>{text.agreedTitle}</h2>
      {list === null || list.kind === "signedOut" ? <ListSkeleton label={text.agreedLoading} />
        : list.kind === "unavailable" ? <LoadAlert body={<>{text.agreedUnavailable} <button type="button" className={styles.act} onClick={retry}>{text.retry}</button></>} />
          : list.items.length === 0 ? <p className={look.quiet}>{text.agreedEmpty}</p> : (
            <>
              {plan.status === "loading" && <p role="status" className={look.quiet}>{text.planLoading}</p>}
              {plan.status === "unavailable" && <LoadAlert body={<>{text.planUnavailable} <button type="button" className={styles.act} onClick={() => void refreshPlan(assignmentId)}>{text.retry}</button></>} />}
              {plan.status === "unsaved" && <p role="alert" className={sheet.error}>{text.planUnsaved}</p>}
              {usable && full && <p role="status" className={look.quiet}>{text.planFull.replace("{max}", String(MAX_STEPS))}</p>}
              <ul>
                {list.items.map((item) => (
                  <li key={item.id}>
                    <p className={styles.sub}>{shownDate(item.heldOn, region)}, {item.topic}</p>
                    {item.disputed ? (
                      <><p>{item.agreed}</p><p className={look.quiet}>{text.agreedDisputed}</p></>
                    ) : (
                      <ul>
                        {stepsOfAgreement(item.agreed).map((step) => (
                          <li key={step} className={styles.step}>
                            <span>{step}</span>
                            {planned.has(step) && plan.status === "ready" ? <span role="status" className={styles.done}>{text.inPlan}</span> : (
                              // An unsaved step is already on the page's list: the same edit sends the list again.
                              <button type="button" className={styles.act} data-opens aria-label={text.addToPlanOf.replace("{step}", step)} disabled={!usable || (full && !planned.has(step))}
                                onClick={() => void changePlan(assignmentId, (steps) => steps.some((s) => s.text === step) ? steps : addStep(steps, step))}>
                                {text.addToPlan}
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
    </section>
  );
}
