// OS-2: the optional `stepsNotReceived` of the process summary, the same break the replay marks. It is declared by
// the browser, not observed, and it says only when, and optionally what the browser says interrupted the recording
// (R-143): no number of steps, nothing about the student. Every
// reader that lists or counts the gaps of the record goes through here, so a list and its state never disagree.
import { isInterruption, type Interruption } from "../../client/replay-marks";
import { zagrebOffset, zagrebWall } from "../../lib/i18n/zagreb";
import { messagesHr } from "../../lib/i18n/messages.hr";

export type StepsNotReceived = { readonly previousEndedAt?: string; readonly nextStartedAt: string; readonly interruption?: Interruption };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

const isItem = (value: unknown): value is StepsNotReceived =>
  isRecord(value) && typeof value.nextStartedAt === "string"
  && (value.previousEndedAt === undefined || typeof value.previousEndedAt === "string")
  && (value.interruption === undefined || isInterruption(value.interruption));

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
  `${mixed ? `${messagesHr.summary.evidenceKind}: ${messagesHr.summary.evidenceKinds.observed}. ${why}` : why} ${messagesHr.summary.gaps.cause}`;

export const declaredKind = (): string => `${messagesHr.summary.evidenceKind}: ${messagesHr.summary.evidenceKinds.declared}.`;

/** What the browser said about the break (R-143); without its statement the cause is unknown. */
export function stepsNotReceivedNote(interruption?: Interruption): string {
  const t = messagesHr.summary.gaps.stepsNotReceived;
  return interruption?.cause === "offline" ? t.noteOffline : interruption?.cause === "unclean_close" ? t.noteUncleanClose : t.note;
}

/** The second line of a row: the kind of evidence and where the statement comes from. */
export const stepsNotReceivedMeta = (interruption?: Interruption): string => `${declaredKind()} ${stepsNotReceivedNote(interruption)}`;

/** The same minute for the track and replay, including a first break or clocks in reverse order. */
export const declaredGapMinute = (step: StepsNotReceived): string =>
  step.previousEndedAt !== undefined && inOrder(step.previousEndedAt, step.nextStartedAt) ? step.previousEndedAt : step.nextStartedAt;

type Clock = (iso: string) => string;

function clockPair(from: string, to: string, at: Clock, offsetOf?: Clock, changedAt = at) {
  const readOffset = Date.parse(from) < Date.parse(to) ? offsetOf : undefined;
  const start = readOffset?.(from), end = readOffset?.(to);
  const stamp = (iso: string, offset?: string) => {
    if (offset === undefined || start === end) return at(iso);
    return `${changedAt(iso)} (UTC${offset.replace(/^([+-])0?(\d{1,2}):00$/, "$1$2")})`;
  };
  return { from: stamp(from, start), to: stamp(to, end) };
}

/** A session or observed interval can repeat or reverse a wall hour on a single Zagreb day.
 * Keep ordinary multi-day ranges as written, with the date at each end. */
export function zagrebPair(from: string, to: string, at: Clock, changedAt = at, offsetOf: Clock = zagrebOffset) {
  const start = Date.parse(from), end = Date.parse(to);
  if (!(start < end)) return { from: at(from), to: at(to) };
  const a = zagrebWall(start), b = zagrebWall(end);
  const sameDay = a.year === b.year && a.month === b.month && a.day === b.day;
  return clockPair(from, to, at, sameDay ? offsetOf : undefined, changedAt);
}

/** Only a caller that knows the zone of its clock supplies offsets (±HH:mm). */
export function stepsNotReceivedLine(
  step: StepsNotReceived, at: (iso: string) => string, offsetOf?: (iso: string) => string,
  t: { readonly at: string; readonly before: string; readonly between: string } = messagesHr.summary.gaps.stepsNotReceived,
): string {
  if (step.previousEndedAt !== undefined && Date.parse(step.previousEndedAt) === Date.parse(step.nextStartedAt)) {
    return t.at.replace("{at}", at(step.nextStartedAt));
  }
  const { previousEndedAt: from, nextStartedAt: to } = step;
  if (from === undefined || !inOrder(from, to)) return t.before.replace("{to}", at(to));
  const pair = clockPair(from, to, at, offsetOf);
  return t.between.replace("{from}", pair.from).replace("{to}", pair.to);
}
