/**
 * FUN-MOJ-PLAN: "Moj plan", a student's own steps for one task. Pure logic over a plain list, plus load and save
 * through the home's browser store (stored.ts). Nothing of it goes to the server; a blocked store keeps the steps
 * for this visit only. Finishing the steps never means the work is submitted.
 */
import { read, write } from "./stored";

export type Step = { readonly id: string; readonly text: string; readonly done: boolean };

export const MAX_STEP_LENGTH = 120;
export const MAX_STEPS = 20;

const keyFor = (taskId: string) => `plan:${taskId}`;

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
      const { id, text, done } = item as Record<string, unknown>;
      if (typeof id !== "string" || id === "" || seen.has(id) || typeof text !== "string" || typeof done !== "boolean") continue;
      const clean = text.trim().slice(0, MAX_STEP_LENGTH);
      if (clean === "") continue;
      seen.add(id);
      steps.push({ id, text: clean, done });
      if (steps.length >= MAX_STEPS) break;
    }
    return steps;
  } catch {
    return [];
  }
}

export function loadSteps(taskId: string): Step[] {
  return parseSteps(read()[keyFor(taskId)]);
}

export function saveSteps(taskId: string, steps: readonly Step[]): void {
  write(keyFor(taskId), JSON.stringify(steps));
}

/** Adds a trimmed step at the end; an empty text or a full list changes nothing. */
export function addStep(steps: readonly Step[], text: string): Step[] {
  const clean = text.trim().slice(0, MAX_STEP_LENGTH).trim();
  if (clean === "" || steps.length >= MAX_STEPS) return [...steps];
  const next = steps.reduce((max, step) => Math.max(max, Number(step.id.replace(/\D/g, "")) || 0), 0) + 1;
  return [...steps, { id: `s${next}`, text: clean, done: false }];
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
