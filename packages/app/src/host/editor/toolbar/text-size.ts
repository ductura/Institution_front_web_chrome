// WEB-2131: the text size on the screen (S.tz in the prototype): five steps, the sheet's type is multiplied by --tz.
// Export and print stay as the faculty's rules say; this only changes what is drawn.
import { toolbarBehaviourHr as t } from "./messages.hr";

// ED-OGL-7: the range of the sample, 85 to 170 percent. A button steps by 10 percent, a slider by 5 percent.
export const ZOOM_MIN = 0.85;
export const ZOOM_MAX = 1.7;
export const ZOOM_STEP = 0.1;
export const ZOOM_SLIDER_STEP = 0.05;
export const DEFAULT_ZOOM = 1;
export const ZOOM_KEY = "ductura.toolbar.zoom.v1";

const toPercent = (zoom: number): number => Math.round(zoom * 100);

/** Any value is rounded to 5 percent and held inside 85 to 170; anything that is not a number is the default. */
export function snapZoom(value: unknown): number {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
  if (!Number.isFinite(n)) return DEFAULT_ZOOM;
  const percent = Math.round((n * 100) / 5) * 5;
  return Math.min(toPercent(ZOOM_MAX), Math.max(toPercent(ZOOM_MIN), percent)) / 100;
}

/** One step smaller (-1) or larger (1) by 10 percent; at the ends the size stays. */
export function stepZoom(current: number, direction: -1 | 1): number {
  return snapZoom(snapZoom(current) + direction * ZOOM_STEP);
}

export const zoomPercent = (zoom: number): number => Math.round(snapZoom(zoom) * 100);
export const canStep = (current: number, direction: -1 | 1): boolean => stepZoom(current, direction) !== snapZoom(current);
export const zoomToast = (zoom: number): string => t.textSizeToast(zoomPercent(zoom));

export function loadZoom(storage: Pick<Storage, "getItem"> | null = zoomStorage()): number {
  try {
    return snapZoom(storage?.getItem(ZOOM_KEY));
  } catch {
    return DEFAULT_ZOOM;
  }
}

// One source for the text size: the toolbar's Prikaz and the status bar's "- 100 % +" both read `zoomNow` through
// `subscribeZoom` (useSyncExternalStore) and both write through `saveZoom`, which tells every listener.
let remembered: number | null = null;
const listeners = new Set<() => void>();
export function subscribeZoom(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
/** The size now: what was saved in this visit, else what this browser keeps. */
export const zoomNow = (): number => remembered ?? loadZoom();

export function saveZoom(zoom: number, storage: Pick<Storage, "setItem"> | null = zoomStorage()): void {
  remembered = snapZoom(zoom);
  listeners.forEach((listener) => listener());
  try {
    storage?.setItem(ZOOM_KEY, String(snapZoom(zoom)));
  } catch {
    // Blocked storage: the size holds for this visit only.
  }
}

function zoomStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}
