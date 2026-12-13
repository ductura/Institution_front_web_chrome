import type { CSSProperties } from "react";

/**
 * The teacher's own way of reading a submitted work (package "Ductura_Predani_rad", "Postavke čitanja"): the
 * interface (graphite or light), the sheet (light or dark), the typeface and the size of the text. They only
 * change how the page looks, so they stay in the browser (localStorage) and nothing about the work, the student
 * or the grade goes with them. A value that is not one of the known ones falls back to the default.
 */
export type Look = {
  readonly theme: "dark" | "light";
  readonly paper: "light" | "dark";
  /** false: Newsreader (serif), true: Instrument (sans). */
  readonly sans: boolean;
  /** Per cent of the usual size of the text. */
  readonly size: number;
};

export const DEFAULT_LOOK: Look = { theme: "dark", paper: "light", sans: false, size: 100 };
export const SIZE_MIN = 80;
export const SIZE_MAX = 150;
export const SIZE_STEP = 10;
export const LOOK_KEY = "ductura.predano.citanje.v1";

export const clampSize = (size: number): number => {
  if (!Number.isFinite(size)) return DEFAULT_LOOK.size;
  return Math.max(SIZE_MIN, Math.min(SIZE_MAX, Math.round(size)));
};

export function normalizeLook(raw: unknown): Look {
  if (typeof raw !== "object" || raw === null) return DEFAULT_LOOK;
  const r = raw as Record<string, unknown>;
  return {
    theme: r.theme === "light" ? "light" : "dark",
    paper: r.paper === "dark" ? "dark" : "light",
    sans: r.sans === true,
    size: typeof r.size === "number" ? clampSize(r.size) : DEFAULT_LOOK.size,
  };
}

/** Where the look is kept; the page's `localStorage` by default (a stand-in in tests). */
export type LookStorage = Pick<Storage, "getItem" | "setItem">;

const browserStorage = (): LookStorage | null => {
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
};

export function readLook(storage: LookStorage | null = browserStorage()): Look {
  if (storage === null) return DEFAULT_LOOK;
  try {
    const text = storage.getItem(LOOK_KEY);
    return text === null ? DEFAULT_LOOK : normalizeLook(JSON.parse(text));
  } catch { return DEFAULT_LOOK; }
}

/** false when the browser refuses (private mode, full): the look then lasts only while the page is open. */
export function writeLook(look: Look, storage: LookStorage | null = browserStorage()): boolean {
  if (storage === null) return false;
  try { storage.setItem(LOOK_KEY, JSON.stringify(look)); return true; } catch { return false; }
}

export type LookChange =
  | { readonly set: "theme"; readonly value: Look["theme"] }
  | { readonly set: "paper"; readonly value: Look["paper"] }
  | { readonly set: "sans"; readonly value: boolean }
  | { readonly step: number }
  | { readonly reset: true };

export function changeLook(look: Look, change: LookChange): Look {
  if ("reset" in change) return DEFAULT_LOOK;
  if ("step" in change) return { ...look, size: clampSize(look.size + change.step) };
  if (change.set === "theme") return { ...look, theme: change.value };
  if (change.set === "paper") return { ...look, paper: change.value };
  return { ...look, sans: change.value };
}

/**
 * What the shell of the reading room puts on its root so that the look takes effect: the two data attributes
 * (`data-reading-theme`, `data-reading-paper`), `data-reading-sans`, and `--reading-size` (1 = usual size).
 */
export function readingScope(look: Look): { readonly "data-reading-theme": string; readonly "data-reading-paper": string; readonly "data-reading-sans": string; readonly style: CSSProperties } {
  return {
    "data-reading-theme": look.theme,
    "data-reading-paper": look.paper,
    "data-reading-sans": String(look.sans),
    style: { ["--reading-size" as string]: String(look.size / 100) },
  };
}
