// IDE-S9: the way to the place another device left later than this one, kept for the offer that asks before going there.
type Go = { readonly go: () => boolean; readonly stay: () => void };

const offers = new WeakMap<object, Go>();
const listeners = new Set<() => void>();

export const elsewhereOf = (editor: object | null): Go | null => (editor && offers.get(editor)) ?? null;

export function offerElsewhere(editor: object, offer: Go | null): void {
  if (elsewhereOf(editor) === offer) return;
  if (offer) offers.set(editor, offer); else offers.delete(editor);
  for (const listener of [...listeners]) listener();
}

export function watchElsewhere(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
