import { createContext, useState } from "react";

import type { PlacedThread } from "@/components/teacher/TeacherComments";
import { defenceRound } from "../../defence";

/** A teacher's working selection, separate from submitting a request for revision. */
export const PlanContext = createContext<{
  omitCreated?: (threadId: string) => void;
  included: (number: number) => boolean;
  toggle: (number: number) => void;
} | null>(null);

/**
 * The open comments and the teacher's choice of them for "Plan dorade", shared by the reading frame and the live
 * frame (ED-NASTAVNIK-ISTA-LJUSKA). A teacher's own comment is in the plan until it is taken out; a finished defence
 * stays readable as a discussion and is included only by explicit choice.
 */
export function usePlanChoices(placed: readonly PlacedThread[]) {
  const [choices, setChoices] = useState<ReadonlyMap<string, boolean>>(new Map());
  const open = placed.filter(({ thread }) => thread.state !== "resolved" && thread.comments[0]?.body?.trim());
  const byNumber = new Map(open.map(({ thread }) => [thread.number, thread]));
  const included = (number: number) => {
    const thread = byNumber.get(number);
    return thread ? choices.get(thread.id) ?? (thread.comments[0]?.role === "teacher" && !defenceRound(thread)?.closed) : false;
  };
  const plan = open.filter(({ thread }) => included(thread.number));
  const omitCreated = (id: string) => setChoices(list => new Map(list).set(id, false));
  const toggle = (number: number) => {
    const thread = byNumber.get(number);
    if (thread) setChoices(list => new Map(list).set(thread.id, !included(number)));
  };
  return { open, plan, included, toggle, omitCreated };
}
