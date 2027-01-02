"use client";

import { useEffect, useState } from "react";

import { deductionLine, pointsRuleHr } from "./messages.hr";
import { MARKS_SAVED, readWorkPoints, type Call, type WorkPoints as Read } from "./port";

const t = pointsRuleHr.account;

/** The sum and the late account of one work, read again after level marks are saved. */
export function useWorkPoints(call: Call, documentId: string): Read | null {
  const [read, setRead] = useState<Read | null>(null);
  useEffect(() => {
    let live = true;
    let last = 0;
    const load = () => {
      const mine = ++last;
      void readWorkPoints(call, documentId).then((found) => { if (live && mine === last) setRead(found); });
    };
    load();
    window.addEventListener(MARKS_SAVED, load);
    return () => { live = false; window.removeEventListener(MARKS_SAVED, load); };
  }, [call, documentId]);
  return read;
}

/** Beside the grade, only for what the teacher switched on; nothing is written into the grade. */
export function WorkPoints({ documentId, call }: { documentId: string; call: Call }) {
  const read = useWorkPoints(call, documentId);
  if (read === null) return null;
  const { sum, late } = read;
  const accounts = late.withheld ? [] : late.submissions.flatMap((s) => s.rule && s.proposal ? [{ ...s, rule: s.rule, proposal: s.proposal }] : []);
  if (sum === null && accounts.length === 0) return null;
  return (
    <div data-work-points="">
      <h3>{t.heading}</h3>
      {sum !== null && <>
        <p>{t.sum(sum.points, sum.max)}</p>
        {sum.missing.length > 0 && <p className="note">{t.missing(sum.missing.length)}</p>}
        {sum.unscored.length > 0 && <p className="note">{t.unscored(sum.unscored.length)}</p>}
      </>}
      {accounts.map(({ submissionId, attempt, lateBySeconds, rule, proposal }) => (
        <p key={submissionId}>
          {t.late(attempt, lateBySeconds)} {deductionLine(rule.deduction)} {t.proposal(proposal.percent)}
          {proposal.points !== null && proposal.pointsAfter !== null && ` ${t.after(proposal.points, proposal.pointsAfter)}`}
        </p>
      ))}
      <p className="note">{t.yours}</p>
    </div>
  );
}
