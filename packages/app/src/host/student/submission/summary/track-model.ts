// WEB-PREDAJA-SAZETO (Daniel 12. 12.): the "Kako je rad nastao" track on step 3. Only what the process summary
// carries is drawn: the sessions, the listed pastes and the gaps in the record. The time between sessions is
// folded into a narrow gutter, so sessions a day apart do not shrink to slivers; a session never gets less than
// a small share, so a short one stays visible and focusable. Pure: the same summary gives the same track.

import { declaredGapMinute, type StepsNotReceived } from "../../../../../../../src/components/summary/steps-not-received.ts";

export type Span = { readonly from: string; readonly to: string };
export type TrackInput = {
  readonly sessions: readonly Span[];
  readonly pastes: readonly { readonly at: Span; readonly characters: number }[];
  readonly gaps: readonly (StepsNotReceived & { readonly evidenceKind?: "declared" })[];
};

export type TrackSession = { readonly number: number; readonly left: number; readonly width: number; readonly from: string; readonly to: string; readonly minutes: number };
export type TrackMark = { readonly left: number; readonly at: Span; readonly characters: number };
export type TrackGap = { readonly left: number; readonly kind: "gap" | "declared" };
export type Track = {
  readonly sessions: readonly TrackSession[];
  readonly pastes: readonly TrackMark[];
  readonly gaps: readonly TrackGap[];
  /** The kinds the legend names: only those on the track. */
  readonly kinds: readonly ("session" | "paste" | TrackGap["kind"])[];
};

/** The gutter between two sessions and the smallest share of one session, in percent of the track. */
export const GUTTER = 2;
export const MIN_SHARE = 0.06;
/** All gutters together never take more than this share of the track, so many sessions never squeeze it to nothing. */
export const MAX_GUTTERS = 20;

const ms = (iso: string) => Date.parse(iso);
const round = (n: number) => Math.round(n * 100) / 100;

export function trackLayout(input: TrackInput): Track {
  const spans = [...input.sessions].filter((s) => Number.isFinite(ms(s.from)) && Number.isFinite(ms(s.to)))
    .sort((a, b) => ms(a.from) - ms(b.from));
  if (spans.length === 0) return { sessions: [], pastes: [], gaps: [], kinds: [] };
  const lengths = spans.map((s) => Math.max(0, ms(s.to) - ms(s.from)));
  const all = lengths.reduce((sum, n) => sum + n, 0);
  const weights = lengths.map((n) => all === 0 ? 1 : Math.max(n / all, MIN_SHARE));
  const weightSum = weights.reduce((sum, n) => sum + n, 0);
  const gutter = spans.length > 1 ? Math.min(GUTTER, MAX_GUTTERS / (spans.length - 1)) : 0;
  const room = 100 - gutter * (spans.length - 1);
  let cursor = 0;
  const sessions = spans.map((s, i) => {
    const width = room * weights[i]! / weightSum;
    const placed = { number: i + 1, left: cursor, width, from: s.from, to: s.to, minutes: Math.round(lengths[i]! / 60000) };
    cursor += width + gutter;
    return placed;
  });
  // A moment's place: inside a session in proportion to its time, between two sessions inside their gutter.
  const place = (iso: string): number => {
    const t = ms(iso);
    for (let i = 0; i < sessions.length; i += 1) {
      const s = sessions[i]!;
      const from = ms(s.from);
      const to = ms(s.to);
      if (t <= from) {
        if (i === 0) return 0;
        const before = sessions[i - 1]!;
        const end = ms(before.to);
        const share = from === end ? 0.5 : (t - end) / (from - end);
        return before.left + before.width + gutter * Math.min(1, Math.max(0, share));
      }
      if (t <= to) return s.left + (to === from ? s.width / 2 : s.width * (t - from) / (to - from));
    }
    return 100;
  };
  const pastes = input.pastes.filter((p) => Number.isFinite(ms(p.at.from)))
    .map((p) => ({ left: round(place(p.at.from)), at: p.at, characters: p.characters }));
  const gaps: TrackGap[] = [];
  for (const gap of input.gaps) {
    const declared = gap.evidenceKind === "declared" || gap.previousEndedAt === undefined;
    const minute = declared ? declaredGapMinute(gap) : gap.previousEndedAt;
    if (Number.isFinite(ms(minute))) gaps.push({ left: round(place(minute)), kind: declared ? "declared" : "gap" });
  }
  const kinds: Track["kinds"][number][] = ["session"];
  if (pastes.length) kinds.push("paste");
  if (gaps.some((g) => g.kind === "gap")) kinds.push("gap");
  if (gaps.some((g) => g.kind === "declared")) kinds.push("declared");
  return {
    sessions: sessions.map((s) => ({ ...s, left: round(s.left), width: round(s.width) })),
    pastes,
    gaps,
    kinds,
  };
}
