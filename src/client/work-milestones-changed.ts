// Tiny in-page signal: a work's milestone deadline was saved, so every view that shows that work's milestones
// (the mentor card and its timeline, the teacher's milestones section) must read them again.
type Listener = () => void;

const listeners = new Map<string, Set<Listener>>();

export function onWorkMilestonesChanged(documentId: string, listener: Listener): () => void {
  const set = listeners.get(documentId) ?? new Set<Listener>();
  set.add(listener);
  listeners.set(documentId, set);
  return () => {
    set.delete(listener);
    if (set.size === 0 && listeners.get(documentId) === set) listeners.delete(documentId);
  };
}

export function notifyWorkMilestonesChanged(documentId: string): void {
  for (const listener of [...(listeners.get(documentId) ?? [])]) listener();
}
