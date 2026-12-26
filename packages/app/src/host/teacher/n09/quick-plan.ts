type Frame = { index: number; ms: number };
const ascending = (a: number, b: number) => a - b;

// A preview samples actual change indices, never synthesizes text or infers typing time.
// The duration includes the time spent looking at the last frame.
export function quickPlan(
  total: number, seconds: number,
  events: readonly { index: number; weight: number }[], ends: readonly number[],
  captions?: { maxFrames: number; priority: readonly number[] },
): Frame[] {
  const duration = Math.round(seconds * 1000);
  if (!Number.isSafeInteger(total) || total < 1 || !Number.isSafeInteger(duration) || duration < Math.min(total, 2)) return [];
  const count = Math.min(total, captions?.maxFrames ?? Math.max(2, Math.floor(duration / 200)));
  const valid = (i: number) => Number.isInteger(i) && i >= 1 && i <= total;
  const boundaries = new Set(ends.filter(valid));
  const importance = new Map<number, number>();
  for (const { index, weight } of events) {
    if (!valid(index) || !Number.isFinite(weight) || weight < 1) continue;
    importance.set(index, Math.max(importance.get(index) ?? 0, Math.min(5, Math.round(weight))));
  }

  const chosen = new Set([1, total]);
  for (const index of captions?.priority ?? []) {
    if (chosen.size >= count) break;
    if (valid(index)) chosen.add(index);
  }
  const groups: number[][] = Array.from({ length: 6 }, () => []);
  for (const [index, weight] of importance) {
    if (!chosen.has(index)) groups[weight]!.push(index);
  }
  // Sample ties across the whole record, even if the input is in reverse order.
  function take(indices: number[], limit: number) {
    if (limit <= 0) return;
    const available = indices.filter(i => !chosen.has(i)).sort(ascending);
    const n = Math.min(limit, available.length);
    for (let i = 0; i < n; i++) chosen.add(available[Math.floor((i + 0.5) * available.length / n)]!);
  }
  const endsOnly = [...boundaries].filter(i => !chosen.has(i) && !importance.has(i));
  const candidates = groups.reduce((n, group) => n + group.length, endsOnly.length);
  const remaining = count - chosen.size;
  if (candidates <= remaining) {
    for (const end of boundaries) chosen.add(end);
    for (const index of importance.keys()) chosen.add(index);
  } else {
    // When crowded, protect a quarter of slots for ordinary changes and share
    // the rest between session boundaries and significant edits.
    const reserved = Math.floor(remaining * 0.75) + chosen.size;
    take([...boundaries], Math.floor((reserved - chosen.size) / 2));
    for (let weight = 5; weight >= 1; weight--) take(groups[weight]!, reserved - chosen.size);
    take([...boundaries], reserved - chosen.size);
  }

  // Select midpoint ranks among unchosen indices. Walk only the chosen set,
  // so even a sparse record with millions of changes needs no full scan.
  const sorted = [...chosen].sort(ascending);
  const missing = count - sorted.length;
  const span = total - sorted.length;
  let skipped = 0;
  for (let i = 0; i < missing; i++) {
    const rank = 1 + Math.floor((i + 0.5) / missing * span);
    while (skipped < sorted.length && sorted[skipped]! <= rank + skipped) skipped++;
    chosen.add(rank + skipped);
  }

  const indices = [...chosen].sort(ascending);
  const weights = indices.map(i => 4 + (importance.get(i) ?? 0) + (boundaries.has(i) ? 2 : 0));
  const sum = weights.reduce((n, w) => n + w, 0);
  let cumulative = 0;
  let elapsed = 0;
  return indices.map((index, i) => {
    cumulative += weights[i]!;
    const until = Math.round(duration * cumulative / sum);
    const ms = until - elapsed;
    elapsed = until;
    return { index, ms };
  });
}
