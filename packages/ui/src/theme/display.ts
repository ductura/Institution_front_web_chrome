/**
 * STU-POSTAVKE-PRIKAZA: personal display settings (text size, reduced motion,
 * higher contrast, wider spacing). Like the theme (theme.ts) they live only in
 * this browser (`localStorage`), are never sent to the server, and apply to the
 * whole document as data-display-* on `<html>`. The text size is not an
 * attribute: the shell multiplies its own scale by it (SideShell), so overlays
 * that divide by the zoom (cssZoomOf) stay in place.
 */

export const DISPLAY_KEY = "ductura.display.v1";
/** Fired on `window` after a change, so the shell follows in the same tab. */
export const DISPLAY_EVENT = "ductura:display";

export const TEXT_SIZES = ["100", "115", "130"] as const;
export const MOTIONS = ["system", "reduce"] as const;
export const CONTRASTS = ["standard", "more"] as const;
export const SPACINGS = ["standard", "wide"] as const;

export interface DisplayPrefs {
  textSize: (typeof TEXT_SIZES)[number];
  motion: (typeof MOTIONS)[number];
  contrast: (typeof CONTRASTS)[number];
  spacing: (typeof SPACINGS)[number];
}

export type DisplayKey = keyof DisplayPrefs;

export const DISPLAY_STEPS: { readonly [K in DisplayKey]: readonly DisplayPrefs[K][] } = {
  textSize: TEXT_SIZES,
  motion: MOTIONS,
  contrast: CONTRASTS,
  spacing: SPACINGS,
};

export const DEFAULT_DISPLAY: Readonly<DisplayPrefs> = Object.freeze({
  textSize: "100",
  motion: "system",
  contrast: "standard",
  spacing: "standard",
});

const KEYS = Object.keys(DISPLAY_STEPS) as DisplayKey[];
/** The attributes on `<html>`; the text size goes to the shell's scale instead. */
const ATTRIBUTES: Partial<Record<DisplayKey, string>> = {
  motion: "data-display-motion",
  contrast: "data-display-contrast",
  spacing: "data-display-spacing",
};

export function isDisplayStep<K extends DisplayKey>(key: K, value: unknown): value is DisplayPrefs[K] {
  return typeof value === "string" && (DISPLAY_STEPS[key] as readonly string[]).includes(value);
}

/** Unknown input never throws: a bad field keeps its default. */
export function parseDisplay(raw: string | null | undefined): DisplayPrefs {
  const out: DisplayPrefs = { ...DEFAULT_DISPLAY };
  if (typeof raw !== "string") return out;
  let input: unknown;
  try {
    input = JSON.parse(raw);
  } catch {
    return out;
  }
  if (typeof input !== "object" || input === null || Array.isArray(input)) return out;
  const record = input as Record<string, unknown>;
  for (const key of KEYS) {
    const value = Object.hasOwn(record, key) ? record[key] : undefined;
    if (isDisplayStep(key, value)) (out as Record<DisplayKey, string>)[key] = value;
  }
  return out;
}

/** The multiplier the shell puts on its own scale: 1, 1.15 or 1.3. */
export const textScale = (prefs: Pick<DisplayPrefs, "textSize">): number => Number(prefs.textSize) / 100;

/** What the browser keeps, read without ever throwing (private mode, blocked storage). */
export function readDisplay(storage: () => Pick<Storage, "getItem"> | undefined): DisplayPrefs {
  try {
    return parseDisplay(storage()?.getItem(DISPLAY_KEY));
  } catch {
    return { ...DEFAULT_DISPLAY };
  }
}

/** Writes data-display-* on `<html>`; a default value removes its attribute. */
export function applyDisplay(root: Pick<HTMLElement, "setAttribute" | "removeAttribute">, prefs: DisplayPrefs): void {
  for (const key of KEYS) {
    const name = ATTRIBUTES[key];
    if (!name) continue;
    if (prefs[key] === DEFAULT_DISPLAY[key]) root.removeAttribute(name);
    else root.setAttribute(name, prefs[key]);
  }
}

/** Keeps, applies and announces a new set; the change still holds for this page if storage is blocked. */
export function saveDisplay(prefs: DisplayPrefs, storage: () => Pick<Storage, "setItem"> | undefined): void {
  try {
    storage()?.setItem(DISPLAY_KEY, JSON.stringify(prefs));
  } catch {
    // Not remembered, but still shown.
  }
  if (typeof document !== "undefined") applyDisplay(document.documentElement, prefs);
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(DISPLAY_EVENT, { detail: prefs }));
}

/** Calls `listener` on a change in this tab (DISPLAY_EVENT) or in another one (storage; no key means it was cleared). */
export function onDisplayChange(listener: (prefs: DisplayPrefs) => void): () => void {
  const own = (event: Event) => listener((event as CustomEvent<DisplayPrefs>).detail);
  const other = (event: StorageEvent) => {
    if (event.key === DISPLAY_KEY || event.key === null) listener(parseDisplay(event.newValue));
  };
  window.addEventListener(DISPLAY_EVENT, own);
  window.addEventListener("storage", other);
  return () => {
    window.removeEventListener(DISPLAY_EVENT, own);
    window.removeEventListener("storage", other);
  };
}

/** True when the system or the person's profile asks for stillness; for motion driven from code. */
export function reducedMotion(): boolean {
  if (typeof document !== "undefined" && document.documentElement.getAttribute(ATTRIBUTES.motion!) === "reduce") return true;
  try {
    return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/** `localStorage`, or undefined where there is none or the browser blocks it: even reaching it can throw. */
export function browserStorage(): Storage | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}
