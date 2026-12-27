// OS-2: the optional `stepsNotReceived` of the process summary, the same break the replay marks. It is declared by
// the browser, not observed, and it says only when: no cause, no number of steps, nothing about the student. Every
// reader that lists or counts the gaps of the record goes through here, so a list and its state never disagree.
import { messagesHr } from "../../lib/i18n/messages.hr";

export type StepsNotReceived = { readonly previousEndedAt?: string; readonly nextStartedAt: string };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

const isItem = (value: unknown): value is StepsNotReceived =>
  isRecord(value) && typeof value.nextStartedAt === "string"
  && (value.previousEndedAt === undefined || typeof value.previousEndedAt === "string");

/** The items of the field; none without it. Null for a value of any other shape. */
export function readStepsNotReceived(summary: object): readonly StepsNotReceived[] | null {
  const field = (summary as { readonly stepsNotReceived?: unknown }).stepsNotReceived;
  if (field === undefined) return [];
  if (!isRecord(field) || field.evidenceKind !== "declared" || !Array.isArray(field.items)) return null;
  return field.items.every(isItem) ? field.items : null;
}

export const stepsNotReceivedOf = (summary: object): readonly StepsNotReceived[] => readStepsNotReceived(summary) ?? [];

/** Every gap the record states: the observed ones and the declared ones. */
export const gapCount = (summary: { readonly gaps: { readonly items: readonly unknown[] } }): number =>
  summary.gaps.items.length + stepsNotReceivedOf(summary).length;

/** Times come from different device clocks, so either order is valid; a reversed pair is written without a range. */
export const inOrder = (from: string, to: string): boolean => !(Date.parse(from) > Date.parse(to));

/** "prije {to}", for a pair that cannot be written as a range. */
export const beforeText = (to: string): string => messagesHr.summary.gaps.before.replace("{to}", to);

/** In a mixed list there is no section-wide label for the observed rows. */
export const observedGapMeta = (why: string, mixed: boolean): string =>
  mixed ? `${messagesHr.summary.evidenceKind}: ${messagesHr.summary.evidenceKinds.observed}. ${why}` : why;

export const declaredKind = (): string => `${messagesHr.summary.evidenceKind}: ${messagesHr.summary.evidenceKinds.declared}.`;

/** The second line of a row: the kind of evidence and where the statement comes from. */
export const stepsNotReceivedMeta = (): string => {
  return `${declaredKind()} ${messagesHr.summary.gaps.stepsNotReceived.note}`;
};

/** The same minute for the track and replay, including a first break or clocks in reverse order. */
export const declaredGapMinute = (step: StepsNotReceived): string =>
  step.previousEndedAt !== undefined && inOrder(step.previousEndedAt, step.nextStartedAt) ? step.previousEndedAt : step.nextStartedAt;

/** The row of one item; `at` writes an instant the way the list around it does. */
export function stepsNotReceivedLine(step: StepsNotReceived, at: (iso: string) => string): string {
  const t = messagesHr.summary.gaps.stepsNotReceived;
  if (step.previousEndedAt !== undefined && Date.parse(step.previousEndedAt) === Date.parse(step.nextStartedAt)) {
    return t.at.replace("{at}", at(step.nextStartedAt));
  }
  return step.previousEndedAt === undefined || !inOrder(step.previousEndedAt, step.nextStartedAt)
    ? t.before.replace("{to}", at(step.nextStartedAt))
    : t.between.replace("{from}", at(step.previousEndedAt)).replace("{to}", at(step.nextStartedAt));
}
