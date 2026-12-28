// IDE-B10: this editor-only choice never writes the profile's motion or transparency settings.
export const SIMPLE_VIEW_KEY = "ductura.editor.simple-view.v1";
let automatic = false;
let current: boolean | undefined;
let unsaved = false;
const listeners = new Set<() => void>();

export function simpleView(): boolean {
  if (automatic) return true;
  try { return current ??= localStorage.getItem(SIMPLE_VIEW_KEY) === "1"; }
  catch { return false; }
}

export function setSimpleView(on: boolean) {
  automatic = false;
  current = on;
  try {
    if (on) localStorage.setItem(SIMPLE_VIEW_KEY, "1");
    else localStorage.removeItem(SIMPLE_VIEW_KEY);
    unsaved = false;
  } catch { unsaved = true; }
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
  // Sample just one frame after an edit, with no background polling. Do not
  // infer device capability or retain timing data outside this editor visit.
  let pending: number | undefined;
  let last = -Infinity;
  let slow = 0;
  function discard() {
    if (pending !== undefined) cancelAnimationFrame(pending);
    pending = undefined;
    slow = 0;
    last = -Infinity;
  }
  function sample(event: Event) {
    if (pending !== undefined || document.hidden || typeof requestAnimationFrame !== "function") return;
    if (!(event.target instanceof Element) || !event.target.closest('.ProseMirror[contenteditable="true"]')) return;
    const start = performance.now();
    if (start - last < 500) return;
    if (start - last > 5000) slow = 0;
    last = start;
    pending = requestAnimationFrame(() => {
      pending = undefined;
      const elapsed = performance.now() - start;
      slow = !document.hidden && elapsed >= 100 && elapsed < 2000 ? slow + 1 : 0;
      if (slow < 3) return;
      automatic = true;
      for (const listener of listeners) listener();
    });
  }
  function stop() {
    document.removeEventListener("input", sample, true);
    document.removeEventListener("visibilitychange", discard);
    discard();
  }
  if (!simpleView()) {
    document.addEventListener("input", sample, true);
    document.addEventListener("visibilitychange", discard);
  }
  // An explicit choice, including turning the automatic mode off, takes precedence.
  const unsubscribe = subscribeSimpleView(() => { stop(); apply(); });
  return () => {
    unsubscribe();
    stop();
    automatic = false;
    // Another tab can change the device setting between works. Only a choice
    // we could not save needs to stay in memory for the next editor.
    if (!unsaved) current = undefined;
    root.removeAttribute("data-editor-simple");
  };
}
