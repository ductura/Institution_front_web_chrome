/**
 * ED-POB-68: the writer's choice of page zoom, kept in this browser. Only the view changes: the page keeps its
 * measures, so it breaks into the same pages. The shell applies it (pageFit), the "Prikaz i čitanje" window sets it.
 */
import { PAGE_ZOOMS, type PageZoom } from "./layout-settings";

export const PAGE_ZOOM_KEY = "ductura.editor.page-zoom";
const listeners = new Set<() => void>();
/** Holds the choice for this visit when storage is blocked. */
let chosen: PageZoom | null = null;

export function pageZoomNow(): PageZoom {
  if (chosen) return chosen;
  try {
    const raw = window.localStorage.getItem(PAGE_ZOOM_KEY);
    return PAGE_ZOOMS.find((z) => z === raw) ?? "normal";
  } catch {
    return "normal";
  }
}

export const pageZoomOnServer = (): PageZoom => "normal";

export function subscribePageZoom(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function savePageZoom(zoom: PageZoom): void {
  chosen = zoom;
  try {
    window.localStorage.setItem(PAGE_ZOOM_KEY, zoom);
  } catch {
    // Blocked storage: the choice holds for this visit only.
  }
  listeners.forEach((listener) => listener());
}
