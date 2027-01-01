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

/** ED-POB-59: where the written line is held, and how often a break is suggested (minutes; 0 is never). */
export const LINE_RATIOS = { middle: 0.5, standard: TYPEWRITER_RATIO, low: 0.67 } as const;
export type LinePosition = keyof typeof LINE_RATIOS;
export const BREAK_MINUTES = [0, 30, 50] as const;
/** What stays clear while the rest is dimmed. */
export const FOCUS_UNITS = ["off", "paragraph", "sentence"] as const;
export type FocusUnit = (typeof FOCUS_UNITS)[number];
export type WritingComfort = { readonly position: LinePosition; readonly focus: FocusUnit; readonly pause: (typeof BREAK_MINUTES)[number] };
export const DEFAULT_COMFORT: WritingComfort = { position: "standard", focus: "off", pause: 0 };

// One key for the whole choice: "1" or "0" (the line is held or not), then only what differs from the default, so
// forgetting this device (src/client/device-forget.ts) still removes everything.
const read = (storage: Pick<Storage, "getItem"> | null): string[] => {
  try {
    return storage?.getItem(TYPEWRITER_KEY)?.split(";") ?? [];
  } catch {
    return [];
  }
};

export function parseComfort(storage: Pick<Storage, "getItem"> | null = safeStorage()): WritingComfort {
  const fields = new Map(read(storage).slice(1).map((part) => part.split("=") as [string, string]));
  const position = fields.get("p");
  return {
    position: position === "middle" || position === "low" ? position : "standard",
    // "1" is what was saved before a sentence could be chosen.
    focus: fields.get("f") === "1" ? "paragraph" : fields.get("f") === "s" ? "sentence" : "off",
    pause: BREAK_MINUTES.find((m) => String(m) === fields.get("b")) ?? 0,
  };
}

const encode = (on: boolean, c: WritingComfort): string =>
  [on ? "1" : "0", ...(c.position === "standard" ? [] : [`p=${c.position}`]), ...(c.focus === "off" ? [] : [c.focus === "sentence" ? "f=s" : "f=1"]), ...(c.pause ? [`b=${c.pause}`] : [])].join(";");

export function loadTypewriter(storage: Pick<Storage, "getItem"> | null = safeStorage()): boolean {
  return read(storage)[0] === "1";
}

export function saveTypewriter(on: boolean, storage: Pick<Storage, "setItem"> | null = safeStorage(), comfort: WritingComfort = DEFAULT_COMFORT): void {
  try {
    storage?.setItem(TYPEWRITER_KEY, encode(on, comfort));
  } catch {
    // Blocked storage: the choice holds for this visit only (the host keeps it in memory).
  }
}

let current: boolean | null = null;
let comfort: WritingComfort | null = null;
const listeners = new Set<() => void>();

/** The choice as the page holds it: read from storage once, then kept in memory (so it also holds when storage is blocked). */
export function getTypewriter(): boolean {
  return (current ??= loadTypewriter());
}

/** The same object until a change, as useSyncExternalStore needs. */
export function getComfort(): WritingComfort {
  return (comfort ??= parseComfort());
}

function write(on: boolean, next: WritingComfort): void {
  current = on;
  comfort = next;
  saveTypewriter(on, safeStorage(), next);
  for (const listener of [...listeners]) listener();
}

export const setTypewriter = (on: boolean): void => write(on, getComfort());
export const setComfort = (change: Partial<WritingComfort>): void => write(getTypewriter(), { ...getComfort(), ...change });

export function subscribeTypewriter(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Test seam: forget the remembered choice so the next read goes to storage again. */
export function forgetTypewriter(): void {
  current = null;
  comfort = null;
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
  readonly ratio?: number;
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
    const delta = typewriterDelta(rect.top, box.top, box.height, options.ratio);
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
