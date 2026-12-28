/**
 * The order of the sources of a work in its steps (contract v2 §5.3): `sourceSet` of a new id puts the source last and no
 * step moves one. A list in another order is therefore written from the first place where the two differ: the sources
 * that stood there leave, and all that belong there enter in the new order. Pure; it knows only identifiers.
 */

export type SourceListChange = {
  /** Every id that leaves by `sourceRemove`, in the old order. */
  readonly removed: readonly string[];
  /** Every id that enters by `sourceSet` at the end, in the new order. */
  readonly appended: readonly string[];
  /** The ids in both: sources the work held all along, in another place now. */
  readonly moved: ReadonlySet<string>;
};

export function sourceListChange(before: readonly string[], after: readonly string[]): SourceListChange {
  const next = new Set(after);
  const kept = before.filter((id) => next.has(id));
  let same = 0;
  while (same < kept.length && kept[same] === after[same]) same++;
  const moved = new Set(kept.slice(same));
  return { removed: before.filter((id) => !next.has(id) || moved.has(id)), appended: after.slice(same), moved };
}

type SourceStep = { readonly stepType: string; readonly source?: { readonly id: string }; readonly sourceId?: string; readonly removedSha256?: string };

/** The end of a run of steps that write one list in another order, and the ids that only moved. */
export type SourceMoveRun = { readonly end: number; readonly moved: ReadonlySet<string> };

/**
 * The run that begins at `steps[from]` over a work that holds `ids`, or null. Only exactly the steps `sourceListChange`
 * gives for the lists before and after are a move: a source that left and came back in any other way did so.
 */
export function sourceMoveRun(ids: readonly string[], steps: readonly SourceStep[], from: number): SourceMoveRun | null {
  const removed: string[] = [];
  const appended: string[] = [];
  let end = from;
  for (; steps[end]?.stepType === "sourceRemove"; end++) removed.push(steps[end]!.sourceId!);
  if (removed.length === 0) return null;
  for (; steps[end]?.stepType === "sourceSet" && steps[end]!.removedSha256 === undefined; end++) appended.push(steps[end]!.source!.id);
  const gone = new Set(removed);
  const change = sourceListChange(ids, ids.filter((id) => !gone.has(id)).concat(appended));
  const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id, i) => id === b[i]);
  return change.moved.size > 0 && same(change.removed, removed) && same(change.appended, appended) ? { end, moved: change.moved } : null;
}
