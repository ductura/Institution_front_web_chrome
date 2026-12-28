// NF5-Q4-RITAM-PREGLED: the state of the raw rhythm in "Pregled rada" and the rows it shows.
// By construction (C13, P-1 rule 4): a row is one burst as the server keeps it, the time it was recorded, the
// number of its gaps and the gaps themselves in the order recorded. There is no function here that sums,
// averages, compares or rates gaps, and nothing is said about the student.
import { DEFAULT_STAMP, type Stamp } from "../../../settings/region/region";

/** One burst of work.input-rhythm.get, as the contract gives it. */
export type RhythmBurst = { readonly id: string; readonly gapsMs: readonly number[]; readonly recordedAt: string };

/** What one read of the rhythm can say. 404 (another's, unknown) reads as `unavailable`: existence is not told. */
export type RhythmRead =
  | { readonly kind: "ready"; readonly bursts: readonly RhythmBurst[] }
  /** Switched off for the work: nothing of it is shown, not even an empty section. */
  | { readonly kind: "off" }
  | { readonly kind: "signedOut" }
  | { readonly kind: "unavailable" };

export type RhythmState = RhythmRead | { readonly kind: "loading" };

/** One row of the table: only what the record holds. */
export type RhythmRow = { readonly id: string; readonly at: string; readonly count: number; readonly gaps: readonly number[] };

/** Rows shown at once; "Prikaži još" adds as many again. */
export const PAGE_SIZE = 50;

/** The bursts oldest first (the server sends them so; the order is kept, never re-sorted). */
export function rowsOf(bursts: readonly RhythmBurst[], stamp: Stamp = DEFAULT_STAMP): readonly RhythmRow[] {
  return bursts.map((burst) => ({ id: burst.id, at: stamp.dateTime(burst.recordedAt), count: burst.gapsMs.length, gaps: burst.gapsMs }));
}

/** The first `pages` pages of rows; never fewer than one page, never more than there are. */
export function visibleRows(rows: readonly RhythmRow[], pages: number): readonly RhythmRow[] {
  return rows.slice(0, Math.max(1, Math.floor(pages)) * PAGE_SIZE);
}

/** The gaps as written in the table: the numbers as recorded, in milliseconds. */
export const gapsText = (gaps: readonly number[]): string => `${gaps.join(", ")} ms`;
