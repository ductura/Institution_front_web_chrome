// IDE-B10: this editor-only choice never writes the profile's motion or transparency settings.
export const SIMPLE_VIEW_KEY = "ductura.editor.simple-view.v1";
let current: boolean | undefined;
const listeners = new Set<() => void>();

export function simpleView(): boolean {
  try { return current ??= localStorage.getItem(SIMPLE_VIEW_KEY) === "1"; }
  catch { return false; }
}

export function setSimpleView(on: boolean) {
  current = on;
  try {
    if (on) localStorage.setItem(SIMPLE_VIEW_KEY, "1");
    else localStorage.removeItem(SIMPLE_VIEW_KEY);
  } catch { /* The choice still holds for this visit. */ }
  for (const listener of listeners) listener();
}

export function subscribeSimpleView(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

// The shell stays mounted even when the controls are hidden.
export function followSimpleView(root: HTMLElement) {
  const apply = () => root.toggleAttribute("data-editor-simple", simpleView());
  apply();
  const unsubscribe = subscribeSimpleView(apply);
  return () => {
    unsubscribe();
    root.removeAttribute("data-editor-simple");
  };
}
