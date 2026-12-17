// ED-OGL-7: typewriter mode ("Zadrži redak pisanja u sredini"). The sheet scrolls so that the line being written stays
// at 42 percent of the visible height, as in the sample (engine.js keepCursor). Pure part first, the listener after.

export const TYPEWRITER_RATIO = 0.42;
export const TYPEWRITER_KEY = "ductura.editor.typewriter.v1";

/** How far the scroll box must move so the caret sits at `ratio` of the box height; below 0 means scroll up. */
export function typewriterDelta(caretTop: number, boxTop: number, boxHeight: number, ratio: number = TYPEWRITER_RATIO): number {
  return caretTop - boxTop - boxHeight * ratio;
}

/** A change smaller than one pixel is not worth a scroll. */
export const worthScrolling = (delta: number): boolean => Math.abs(delta) >= 1;

export type TypewriterState = {
  /** The selection is a single point (no range). */
  readonly collapsed: boolean;
  /** An input method composition (accents, dictation keyboards) is under way. */
  readonly composing: boolean;
  /** The editor holds the focus. */
  readonly focused: boolean;
};

/** The caret is followed only for a point selection in the focused editor, never in the middle of a composition. */
export const shouldFollowCaret = (s: TypewriterState): boolean => s.collapsed && s.focused && !s.composing;

export function loadTypewriter(storage: Pick<Storage, "getItem"> | null = safeStorage()): boolean {
  try {
    return storage?.getItem(TYPEWRITER_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveTypewriter(on: boolean, storage: Pick<Storage, "setItem"> | null = safeStorage()): void {
  try {
    storage?.setItem(TYPEWRITER_KEY, on ? "1" : "0");
  } catch {
    // Blocked storage: the choice holds for this visit only (the host keeps it in memory).
  }
}

let current: boolean | null = null;
const listeners = new Set<() => void>();

/** The choice as the page holds it: read from storage once, then kept in memory (so it also holds when storage is blocked). */
export function getTypewriter(): boolean {
  return (current ??= loadTypewriter());
}

export function setTypewriter(on: boolean): void {
  current = on;
  saveTypewriter(on);
  for (const listener of [...listeners]) listener();
}

export function subscribeTypewriter(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Test seam: forget the remembered choice so the next read goes to storage again. */
export function forgetTypewriter(): void {
  current = null;
}

/**
 * Starts following the caret in `scrollBox`; returns the function that stops it. `getCaretRect` gives the caret's
 * rectangle (null when there is none). Scrolling is done once per animation frame.
 */
export function followCaret(options: {
  readonly scrollBox: HTMLElement;
  readonly getCaretRect: () => { top: number } | null;
  readonly isComposing: () => boolean;
  readonly isCollapsed: () => boolean;
  readonly isFocused: () => boolean;
  readonly doc?: Document;
}): () => void {
  const doc = options.doc ?? options.scrollBox.ownerDocument;
  let frame = 0;
  const run = () => {
    frame = 0;
    if (!shouldFollowCaret({ collapsed: options.isCollapsed(), focused: options.isFocused(), composing: options.isComposing() })) return;
    const rect = options.getCaretRect();
    if (rect === null) return;
    const box = options.scrollBox.getBoundingClientRect();
    const delta = typewriterDelta(rect.top, box.top, box.height);
    if (worthScrolling(delta)) options.scrollBox.scrollTop += delta;
  };
  const schedule = () => { if (frame === 0) frame = requestAnimationFrame(run); };
  doc.addEventListener("selectionchange", schedule);
  doc.addEventListener("compositionend", schedule);
  return () => {
    doc.removeEventListener("selectionchange", schedule);
    doc.removeEventListener("compositionend", schedule);
    if (frame !== 0) cancelAnimationFrame(frame);
  };
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}
