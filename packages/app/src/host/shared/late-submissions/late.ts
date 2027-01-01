"use client";

// 5-M21: the submissions made after the deadline, as the server gives them to the student and to the teacher. Only
// shown: no points are counted or taken here, and nothing is worked out from the person's own clock.
import { useEffect, useState } from "react";
import { hrPlural } from "@ductura/ui";

import migrationContracts from "../../../../../../src/client/migration-contracts.generated.json" with { type: "json" };
import { matchesSchema, type Schema } from "../../../../../../src/client/schema-check";
import { lateText as t } from "./messages.hr";

export type LateSubmission = {
  readonly submissionId: string;
  readonly dueAt: string;
  readonly lateBySeconds: number;
  /** Null when no rule was recorded by the deadline. */
  readonly rule: { readonly lateSubmissionAllowed: boolean; readonly consequence: string | null; readonly setAt: string } | null;
};
export type LateRead =
  | { readonly kind: "ready"; readonly submissions: readonly LateSubmission[] }
  /** The names of the assignment are hidden: a late submission would point to its student. */
  | { readonly kind: "withheld" }
  /** A server without the route: the history stays as it was. */
  | { readonly kind: "older" }
  | { readonly kind: "signedOut" }
  | { readonly kind: "unavailable" };

type Route = "student.late-submissions.get" | "teacher.late-submissions.get";
type Answer = { readonly ok: true; readonly status: number; readonly body?: unknown } | { readonly ok: false; readonly status: number };

/** A rejected or malformed answer reads as "unavailable", never as "nothing was late". */
export async function readLate(route: Route, ask: () => Promise<Answer>): Promise<LateRead> {
  try {
    const answer = await ask();
    if (!answer.ok) return { kind: answer.status === 401 ? "signedOut" : answer.status === 404 ? "older" : "unavailable" };
    const schema = migrationContracts[route].responses["200"].content["application/json"].schema as Schema;
    if (answer.status !== 200 || !matchesSchema(schema, answer.body)) return { kind: "unavailable" };
    const body = answer.body as { withheld?: boolean; submissions?: readonly LateSubmission[] };
    return body.withheld === true ? { kind: "withheld" } : { kind: "ready", submissions: body.submissions ?? [] };
  } catch {
    return { kind: "unavailable" };
  }
}

export type Late = { readonly read: LateRead | null; readonly retry: () => void };

/** Asked only when the history holds a submission after the deadline; `key` names whose history it is. */
export function useLate(key: string, needed: boolean, ask: () => Promise<LateRead>): Late {
  const [state, setState] = useState<{ key: string; read: LateRead } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!needed) return;
    let live = true;
    void ask().then((read) => { if (live) setState({ key, read }); });
    return () => { live = false; };
    // `ask` is a new function on each render; the key says when it asks about something else.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, needed, attempt]);
  return { read: needed && state?.key === key ? state.read : null, retry: () => { setState(null); setAttempt((n) => n + 1); } };
}

/** "2 dana i 3 sata", in the case of "predano … nakon roka". Whole units, never rounded up. */
export function lateBy(seconds: number): string {
  const minutes = Math.floor(seconds / 60), hours = Math.floor(minutes / 60);
  const two = (value: number, unit: readonly [string, string, string], next: number, small: readonly [string, string, string]) =>
    `${value} ${hrPlural(value, unit)}${next === 0 ? "" : `${t.and}${next} ${hrPlural(next, small)}`}`;
  if (hours >= 24) return two(Math.floor(hours / 24), t.days, hours % 24, t.hours);
  if (hours >= 1) return two(hours, t.hours, minutes % 60, t.minutes);
  return minutes >= 1 ? two(minutes, t.minutes, 0, t.minutes) : t.underMinute;
}
