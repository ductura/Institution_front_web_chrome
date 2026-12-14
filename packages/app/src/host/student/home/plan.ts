/**
 * FUN-MOJ-PLAN: "Moj plan", a student's own steps for one task. Pure logic over a plain list, plus load and save
 * in this browser's localStorage. Nothing of it goes to the server; a blocked store keeps the steps for this visit
 * only. Finishing the steps never means the work is submitted.
 */
/** `day` is the date the student plans to work on the step, `YYYY-MM-DD`; it never moves the task's deadline. */
export type Step = { readonly id: string; readonly text: string; readonly done: boolean; readonly day?: string };

/** A real calendar date written `YYYY-MM-DD` (2026-02-30 is not one). */
export function isPlanDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number) as [number, number, number];
  const at = new Date(Date.UTC(y, m - 1, d));
  return at.getUTCFullYear() === y && at.getUTCMonth() === m - 1 && at.getUTCDate() === d;
}

export const MAX_STEP_LENGTH = 120;
export const MAX_STEPS = 20;

/**
 * Each task's steps under their own key, never in the home's display settings (which stay after a sign-out). The
 * prefix is one of the person's own notes in src/client/device-forget.ts (PERSONAL_NOTES): at sign-out the steps are
 * put aside under that person's scope and come back only when the same person signs in here again.
 */
export const PLAN_KEY_PREFIX = "ductura.plan.v1:";

export const planKey = (taskId: string) => `${PLAN_KEY_PREFIX}${taskId}`;

/** The steps of this visit when the store refuses them. */
const visit = new Map<string, string>();
export const isTemporaryPlan = (taskId: string): boolean => visit.has(planKey(taskId));

/** Reads a saved value defensively: anything that is not a list of {id, text, done} is dropped. */
export function parseSteps(raw: string | undefined): Step[] {
  if (raw === undefined) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    const seen = new Set<string>();
    const steps: Step[] = [];
    for (const item of value) {
      if (item === null || typeof item !== "object") continue;
      const { id, text, done, day } = item as Record<string, unknown>;
      if (typeof id !== "string" || id === "" || seen.has(id) || typeof text !== "string" || typeof done !== "boolean") continue;
      const clean = text.trim().slice(0, MAX_STEP_LENGTH);
      if (clean === "") continue;
      seen.add(id);
      // An old step has no day; an unreadable day is dropped and the step stays.
      steps.push(isPlanDay(day) ? { id, text: clean, done, day } : { id, text: clean, done });
      if (steps.length >= MAX_STEPS) break;
    }
    return steps;
  } catch {
    return [];
  }
}

export function loadSteps(taskId: string): Step[] {
  const key = planKey(taskId);
  if (visit.has(key)) return parseSteps(visit.get(key));
  try {
    return parseSteps(window.localStorage.getItem(key) ?? undefined);
  } catch {
    return parseSteps(visit.get(key));
  }
}

export function saveSteps(taskId: string, steps: readonly Step[]): void {
  const key = planKey(taskId);
  const value = JSON.stringify(steps);
  try {
    window.localStorage.setItem(key, value);
    visit.delete(key);
  } catch {
    visit.set(key, value);
  }
}

/** Adds a trimmed step at the end; an empty text or a full list changes nothing. */
export function addStep(steps: readonly Step[], text: string): Step[] {
  const clean = text.trim().slice(0, MAX_STEP_LENGTH).trim();
  if (clean === "" || steps.length >= MAX_STEPS) return [...steps];
  const next = steps.reduce((max, step) => Math.max(max, Number(step.id.replace(/\D/g, "")) || 0), 0) + 1;
  return [...steps, { id: `s${next}`, text: clean, done: false }];
}

/** Sets the day a step is planned for, or clears it with `null` (or anything that is not a real date). */
export function setDay(steps: readonly Step[], id: string, day: string | null): Step[] {
  return steps.map((step) => {
    if (step.id !== id) return step;
    const { day: _old, ...rest } = step;
    return isPlanDay(day) ? { ...rest, day } : rest;
  });
}

export function setDone(steps: readonly Step[], id: string, done: boolean): Step[] {
  return steps.map((step) => (step.id === id ? { ...step, done } : step));
}

export function removeStep(steps: readonly Step[], id: string): Step[] {
  return steps.filter((step) => step.id !== id);
}

/** The first step not yet finished, in the student's own order. */
export function nextStep(steps: readonly Step[]): Step | null {
  return steps.find((step) => !step.done) ?? null;
}

export function progress(steps: readonly Step[]): { done: number; total: number } {
  return { done: steps.filter((step) => step.done).length, total: steps.length };
}
