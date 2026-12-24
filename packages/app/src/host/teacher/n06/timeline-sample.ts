// PRIKAZ-RADA-GRAF: a local sample of several sessions for viewing "Kako je rad nastao" against the fake server, which
// records one session. Used only when NEXT_PUBLIC_PRIKAZ_PRIMJER is "1" in a local dev server; synthetic, no real data.
import type { ProcessSummaryV1 } from "../../../../../../src/client/process-summary";
import type { OriginComposition } from "../../shared/provenance/origin";

export const SAMPLE_ON = process.env.NEXT_PUBLIC_PRIKAZ_PRIMJER === "1";

const span = (from: string, to: string) => ({ from: `2026-11-${from}:00.000Z`, to: `2026-11-${to}:00.000Z` });

export const sampleSessions: ProcessSummaryV1["sessions"]["items"] = [
  span("02T13:05", "02T14:10"), span("03T17:20", "03T19:00"), span("05T08:40", "05T09:15"),
  span("07T15:00", "07T17:10"), span("09T18:30", "09T19:50"), span("11T10:10", "11T12:00"), span("13T19:00", "13T20:00"),
];

export const sampleWords: readonly number[] = [420, 690, 180, 1050, 520, 610, 140];

export const samplePastes: ProcessSummaryV1["pastes"]["listed"] = [
  { at: { from: "2026-11-05T08:52:00.000Z", to: "2026-11-05T08:52:00.000Z" }, characters: 640, origin: "not_observed" },
  { at: { from: "2026-11-09T19:02:00.000Z", to: "2026-11-09T19:02:00.000Z" }, characters: 1210, origin: "not_observed" },
  { at: { from: "2026-11-11T11:15:00.000Z", to: "2026-11-11T11:15:00.000Z" }, characters: 380, origin: "not_observed" },
];

export const sampleComposition: OriginComposition = {
  totalCodePoints: 21_400,
  shares: [
    { kind: "typed", codePoints: 18_190, percent: 85 },
    { kind: "pasted_known", codePoints: 2_140, percent: 10 },
    { kind: "assistant_inserted", codePoints: 1_070, percent: 5 },
  ],
  segments: [],
  rhythmRecorded: false,
};

/** A few synthetic typing bursts in each sample session (gaps in ms), so the rhythm line has something to show. */
export const sampleBursts: readonly { readonly gapsMs: readonly number[]; readonly recordedAt: string }[] = sampleSessions.flatMap((s, i) =>
  [0, 1, 2].map((k) => ({
    gapsMs: Array.from({ length: 12 }, (_, j) => 140 + ((i * 37 + k * 23 + j * 17) % 160)),
    recordedAt: new Date(Date.parse(s.from) + (k + 1) * 600_000).toISOString(),
  })));
