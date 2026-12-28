// Browser reports and observed gaps can describe the same break. Keep both sources distinct.
import { messagesHr } from "../../lib/i18n/messages.hr";
import type { ProcessSummaryV1 } from "../../client/process-summary";

type StepsNotReceived = NonNullable<ProcessSummaryV1["stepsNotReceived"]>["items"][number];

/** Times come from different device clocks, so either order is valid; a reversed pair is written without a range. */
export const inOrder = (from: string, to: string): boolean => !(Date.parse(from) > Date.parse(to));

/** "prije {to}", for a pair that cannot be written as a range. */
export const beforeText = (to: string): string => messagesHr.summary.gaps.before.replace("{to}", to);

/** In a mixed list there is no section-wide label for the observed rows. */
export const observedGapMeta = (why: string, mixed: boolean): string =>
  mixed ? `${messagesHr.summary.evidenceKind}: ${messagesHr.summary.evidenceKinds.observed}. ${why}` : why;

const declaredKind = (): string => `${messagesHr.summary.evidenceKind}: ${messagesHr.summary.evidenceKinds.declared}.`;

/** The second line of a row: the kind of evidence and where the statement comes from. */
export const stepsNotReceivedMeta = (): string => {
  return `${declaredKind()} ${messagesHr.summary.gaps.stepsNotReceived.note}`;
};

/** The same minute for the track and replay, including a first break or clocks in reverse order. */
export const declaredGapMinute = (step: StepsNotReceived): string =>
  step.previousEndedAt !== undefined && inOrder(step.previousEndedAt, step.nextStartedAt) ? step.previousEndedAt : step.nextStartedAt;

/** Only a caller that knows the zone of its clock supplies offsets (±HH:mm). */
export function stepsNotReceivedLine(
  step: StepsNotReceived, at: (iso: string) => string, offsetOf?: (iso: string) => string,
): string {
  const t = messagesHr.summary.gaps.stepsNotReceived;
  if (step.previousEndedAt !== undefined && Date.parse(step.previousEndedAt) === Date.parse(step.nextStartedAt)) {
    return t.at.replace("{at}", at(step.nextStartedAt));
  }
  const { previousEndedAt: from, nextStartedAt: to } = step;
  if (from === undefined || !inOrder(from, to)) return t.before.replace("{to}", at(to));
  const readOffset = Date.parse(from) < Date.parse(to) ? offsetOf : undefined;
  const start = readOffset?.(from), end = readOffset?.(to);
  const stamp = (iso: string, offset?: string) => {
    if (offset === undefined || start === end) return at(iso);
    return `${at(iso)} (UTC${offset.replace(/^([+-])0?(\d{1,2}):00$/, "$1$2")})`;
  };
  return t.between.replace("{from}", stamp(from, start)).replace("{to}", stamp(to, end));
}
