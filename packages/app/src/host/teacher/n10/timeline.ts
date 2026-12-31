/**
 * Where the moments stand on the line, in per cent: by their time between the first and the last, pushed apart only as far
 * as two neighbours need to stay apart (`gap`), so that each icon can be pressed and its label read.
 */
export function placesOnLine(times: readonly number[], gap: number, from = 0, to = 100): readonly number[] {
  if (times.length < 2) return times.map(() => (from + to) / 2);
  const first = times[0]!, whole = times.at(-1)! - first;
  const at = times.map((t, i) => from + (whole > 0 ? (t - first) / whole : i / (times.length - 1)) * (to - from));
  for (let i = 1; i < at.length; i++) at[i] = Math.max(at[i]!, at[i - 1]! + gap);
  at[at.length - 1] = Math.min(at.at(-1)!, to);
  for (let i = at.length - 2; i >= 0; i--) at[i] = Math.min(at[i]!, at[i + 1]! - gap);
  return at;
}
