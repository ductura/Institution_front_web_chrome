// NASTANAK-PREGLED (Daniel 24. 12. 2026.): how many words each session put in and took out, by the kind of change the replay
// shows. Read from the same verified record and the same kinds as "Tijek pisanja", so the columns and the replay can never
// name one change differently. Counts of recorded changes only (D-317): nothing here is a share, a rank or a verdict.
import type { ReplayPlayer } from "@/client/replay-record/replay-player";

import { lookKinds, type LookKind } from "../n09/kinds";
import { changeTexts } from "../n09/panel-model";
import { historiesOf, type Histories } from "../n09/video";

/** The parts of a column, from the bottom up. `other` is what came in by none of the four: an import, the assistant, a restored version. */
export const MIX_KINDS = ["type", "replace", "suggestion", "paste", "other"] as const;
export type MixKind = (typeof MIX_KINDS)[number];
/** `first`: the index of the session's first change in the replay, so the replay opens at it. */
export type SessionMix = { readonly added: Readonly<Record<MixKind, number>>; readonly removed: number; readonly first: number };

const MIX_OF: Partial<Record<LookKind, MixKind>> = { type: "type", replace: "replace", suggestion: "suggestion", paste: "paste" };

/** A word as the server counts it (`wordsOf` of session-words.ts): letters, marks and digits, an apostrophe or a hyphen inside. */
const WORD = /[\p{L}\p{M}\p{N}]+(?:['’-][\p{L}\p{M}\p{N}]+)*/gu;

/** One letter per character of a paragraph: which part it came in by within the segment, or `.` when it was there before. */
const MARK: Record<MixKind, string> = { type: "t", replace: "r", suggestion: "s", paste: "p", other: "o" };
const KIND = new Map(MIX_KINDS.map((kind) => [MARK[kind], kind] as const));
const OLD = ".";

/** The owners after an edit: the characters both texts share at the start and at the end keep theirs, the rest is `mark`. */
export function ownersAfter(before: string, after: string, owners: string, mark: string): string {
  const shorter = Math.min(before.length, after.length);
  let start = 0, end = 0;
  while (start < shorter && before[start] === after[start]) start += 1;
  while (end < shorter - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end += 1;
  return owners.slice(0, start) + mark.repeat(after.length - start - end) + owners.slice(owners.length - end);
}

/** The part most of the word's new characters came in by; null for a word nothing in the segment touched. */
function wordKind(owners: string): MixKind | null {
  let best: MixKind | null = null, most = 0;
  for (const [mark, kind] of KIND) {
    const n = owners.split(mark).length - 1;
    if (n > most) { best = kind; most = n; }
  }
  return best;
}

type Paragraph = { was: string; now: string; owners: string };
type Tally = { added: Record<MixKind, number>; removed: number };
const none = (): Tally => ({ added: { type: 0, replace: 0, suggestion: 0, paste: 0, other: 0 }, removed: 0 });

/**
 * The words of one segment, counted as the server counts them: the changed paragraphs at its end against the same paragraphs
 * at its start. A word that moved, or came and went within the segment, counts as neither. Each new word is then given to the
 * part that wrote it.
 */
export function segmentWords(paragraphs: Iterable<Paragraph>): Tally {
  const all = [...paragraphs];
  const left = new Map<string, number>();
  for (const p of all) for (const word of p.was.match(WORD) ?? []) left.set(word, (left.get(word) ?? 0) + 1);
  const words = all.flatMap((p) => [...p.now.matchAll(WORD)].map((m) => ({ word: m[0], kind: wordKind(p.owners.slice(m.index, m.index + m[0].length)) })));
  const tally = none();
  // The untouched words take their places first, so of two equal words the new one is the one counted as new.
  for (const { word, kind } of [...words.filter((w) => w.kind === null), ...words.filter((w) => w.kind !== null)]) {
    const places = left.get(word) ?? 0;
    if (places > 0) left.set(word, places - 1);
    else tally.added[kind ?? "other"] += 1;
  }
  for (const n of left.values()) tally.removed += n;
  return tally;
}

/** The words of every segment that holds a change, by the segment's place in the record. */
export function wordsBySegment(histories: Histories, segmentOf: ReadonlyMap<number, number>, kinds: ReadonlyMap<number, LookKind>): Map<number, Tally> {
  const segments = new Map<number, Map<string, Paragraph>>();
  for (const [id, history] of histories) {
    for (const e of history) {
      if (e.entry !== "change") continue;
      const segment = segmentOf.get(e.index);
      if (segment === undefined) continue;
      const paragraphs = segments.get(segment) ?? new Map<string, Paragraph>();
      segments.set(segment, paragraphs);
      const before = e.before ?? "", after = e.after ?? "";
      const p = paragraphs.get(id) ?? { was: before, now: before, owners: OLD.repeat(before.length) };
      paragraphs.set(id, { was: p.was, now: after, owners: ownersAfter(before, after, p.owners, MARK[MIX_OF[kinds.get(e.index) ?? "format"] ?? "other"]) });
    }
  }
  return new Map([...segments].map(([segment, paragraphs]) => [segment, segmentWords(paragraphs.values())]));
}

/** Two sessions may begin in the same minute; their order then tells them apart. `starts` in the order of the record. */
export function sessionKeys(starts: readonly string[]): readonly string[] {
  const seen = new Map<string, number>();
  return starts.map((start) => {
    const nth = seen.get(start) ?? 0;
    seen.set(start, nth + 1);
    return `${start}#${nth}`;
  });
}

export type Span = { readonly from: string; readonly to: string };

/** The minutes of every segment of a verified record, in its order: the same ones the server makes the sessions of the summary from. */
export const segmentSpans = (segments: readonly string[]): readonly Span[] => segments.map((text) => {
  const { observedStartedAt, observedEndedAt } = JSON.parse(text) as { observedStartedAt: string; observedEndedAt: string };
  return { from: observedStartedAt, to: observedEndedAt };
});

/** The session a segment was written in, by its minutes; -1 for one written after the summary was read. */
const sessionOfSegment = (sessions: readonly Span[], segment: Span): number =>
  sessions.findIndex((s) => Date.parse(s.from) <= Date.parse(segment.from) && Date.parse(segment.to) <= Date.parse(s.to));

/**
 * The mix of every session of the summary that holds a change, by its key (`sessionKeys`). The replay's own sessions are not
 * used: they are openings of the work, and one opening may hold several sessions of the summary or a part of one.
 */
export function sessionMixes(player: Pick<Extract<ReplayPlayer, { ok: true }>, "entries" | "paragraphHistory">, segments: readonly Span[], sessions: readonly Span[]): ReadonlyMap<string, SessionMix> {
  const changes = player.entries.flatMap((e) => (e.entry === "change" ? [e.change] : []));
  const histories = historiesOf(changes, player.paragraphHistory);
  const words = wordsBySegment(histories, new Map(changes.map((c) => [c.index, c.segment])), lookKinds(changes, changeTexts(histories)));
  const keys = sessionKeys(sessions.map((s) => s.from));
  const mixes = new Map<string, Tally & { first: number }>();
  for (const { segment, index } of changes.filter((c, i) => c.segment !== changes[i - 1]?.segment)) {
    const key = keys[sessionOfSegment(sessions, segments[segment]!)];
    if (key === undefined) continue;
    const sum = mixes.get(key) ?? { ...none(), first: index }, tally = words.get(segment);
    mixes.set(key, sum);
    if (tally === undefined) continue;
    for (const kind of MIX_KINDS) sum.added[kind] += tally.added[kind];
    sum.removed += tally.removed;
  }
  return mixes;
}
