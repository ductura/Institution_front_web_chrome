"use client";

import { useEffect, useState } from "react";
import { readFormatRules, type RulesRead } from "../format-check/format-rules-port";
import { lengthGoalOf, measureIn } from "./length-goal";
import { oglAlatiHr } from "./messages.hr";

/** ED-NOV-03: "where the work stands" in the unit the faculty's rule uses. Silent when the rules hold no such goal. */
export function LengthGoalLine({ assignmentId, chars, read = readFormatRules }: {
  assignmentId: string;
  chars: number;
  read?: (assignmentId: string) => Promise<RulesRead>;
}) {
  const [rules, setRules] = useState<{ readonly id: string; readonly result: RulesRead } | null>(null);
  useEffect(() => {
    let live = true;
    void read(assignmentId).then((result) => { if (live) setRules({ id: assignmentId, result }); });
    return () => { live = false; };
  }, [assignmentId, read]);
  const result = rules?.id === assignmentId ? rules.result : null;
  if (result === null) return null;
  const t = oglAlatiHr.length;
  if (result.kind !== "ready") return result.kind === "notFound" ? null : <><br />{result.kind === "signIn" ? t.signIn : t.unavailable}</>;
  const goal = result.faculty ? lengthGoalOf(result.faculty.rules) : null;
  return goal === null ? null : <><br />{t.goal(goal, measureIn(goal, chars))}</>;
}
