// R-185: the views already looked at, so one can go back to the previous one. Kept only while the replay is open; nothing is
// stored or sent. A view is the chosen change and what the record is narrowed to.
export interface View {
  n: number;
  scoped: string | null;
  portion: { value: string; label: string; steps: number[]; baseline: number | null } | null;
  filter: ReadonlySet<string>;
  only: number | null;
}
export type ViewTrail = { past: View[]; current: View; leftAt: number };

const KEPT = 50;
/** A dragged slider passes many places; only the one it started from is kept. */
const SETTLE_MS = 800;

export const viewTrail = (current: View): ViewTrail => ({ past: [], current, leftAt: -Infinity });

const narrowed = (a: View, b: View) => a.scoped !== b.scoped || a.only !== b.only || a.portion?.value !== b.portion?.value
  || a.portion?.steps.join() !== b.portion?.steps.join();

/** One step to a neighbouring change moves the current view; a jump or another narrowing leaves the earlier one behind. */
function jumped(a: View, b: View, steps: readonly number[]): boolean {
  const from = steps.indexOf(a.n), to = steps.indexOf(b.n);
  return from >= 0 && to >= 0 ? Math.abs(to - from) > 1 : Math.abs(b.n - a.n) > 1;
}

/** `playing` skips automatic progress. Only explicit clicks change the kind filter. */
export function seeView<T extends ViewTrail>(trail: T, next: View, steps: readonly number[], playing: boolean, now: number): ViewTrail {
  const { filter } = trail.current;
  const changedFilter = filter.size !== next.filter.size || [...filter].some(kind => !next.filter.has(kind));
  const changedScope = changedFilter || narrowed(trail.current, next);
  if ((playing && !changedFilter) || (!changedScope && !jumped(trail.current, next, steps))) return { ...trail, current: next };
  // Only consecutive position jumps can be part of a drag. A filter
  // change is its own decision and may itself be where a drag starts.
  if (!changedScope && now - trail.leftAt < SETTLE_MS) return { ...trail, current: next, leftAt: now };
  return { past: [...trail.past, trail.current].slice(-KEPT), current: next, leftAt: changedScope ? -Infinity : now };
}

export function previousView(trail: ViewTrail): { view: View; trail: ViewTrail } | null {
  const view = trail.past.at(-1);
  return view ? { view, trail: { past: trail.past.slice(0, -1), current: view, leftAt: -Infinity } } : null;
}
