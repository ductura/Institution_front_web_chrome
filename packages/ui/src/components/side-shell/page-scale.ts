// DIZ-TECNA-LJESTVICA (Daniel 11. 12.): on every screen the app looks the same as on the reference,
// only larger. The whole shell (rail and page) grows with the window, so a wide monitor shows the same
// composition instead of a narrow column in empty space. Up to the reference nothing changes.

/** Window width (px) at which the app is drawn at its own size; above the narrow-rail range (1100). */
export const PAGE_BASE_W = 1280;
/** Window height (px) the scaled app still needs, so a wide but short window keeps its menus. */
export const PAGE_BASE_H = 580;
/** The largest scale, for very wide monitors. */
export const PAGE_MAX = 3;

/** The scale of the app for the window, rounded to hundredths; 1 up to the reference. */
export function pageScale(viewWidth: number, viewHeight: number): number {
  if (!Number.isFinite(viewWidth) || !Number.isFinite(viewHeight) || viewWidth <= PAGE_BASE_W) return 1;
  const scale = Math.min(viewWidth / PAGE_BASE_W, viewHeight / PAGE_BASE_H, PAGE_MAX);
  return scale <= 1 ? 1 : Math.round(scale * 100) / 100;
}

/**
 * The CSS zoom an element is drawn at (the shell's scale inside it, 1 elsewhere). Rects and pointer
 * coordinates are viewport px, but inline px and scroll offsets inside a zoomed box are its own px:
 * divide viewport px by this before writing them back.
 */
export function cssZoomOf(el: Element | null | undefined): number {
  const zoom = (el as { currentCSSZoom?: unknown } | null | undefined)?.currentCSSZoom;
  return typeof zoom === "number" && Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
}
