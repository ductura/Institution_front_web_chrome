/**
 * OPORAVAK-SLANJA: the open work's question before a page of the app is left. The host's links and the work's own
 * steps go through `leaveWork`; a work whose sheet holds words this device lacks takes the step over and finishes it
 * once they are held or the student decided. With no open work the step goes at once.
 */
export type LeaveHold = (go: () => void, to?: string) => boolean;

let held: LeaveHold | null = null;

/** Takes the leaving steps over while a work is open; the returned function gives them back. */
export function holdLeaving(hold: LeaveHold): () => void {
  held = hold;
  return () => { if (held === hold) held = null; };
}

/** Leaves at once, unless the open work took the step over. `to` is the app's path, without the base. */
export function leaveWork(go: () => void, to?: string): void {
  if (held?.(go, to) !== true) go();
}
