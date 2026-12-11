// ED-TECNA-LJESTVICA: the editor grows with the window, like the rest of the app (DIZ-TECNA-LJESTVICA).
// Up to the reference width nothing changes; above it the whole page is zoomed in proportion, capped by the
// window's height so a wide, short window does not push the page out of view. The value sits in
// --editor-scale on <html>; prototype-look.css zooms <body> with it while the editor is open, never in print.
// Code that turns screen px (getBoundingClientRect, clientX) into CSS px divides by element.currentCSSZoom.

/** Up to this width the editor looks as it does today: every breakpoint (layout-settings BREAKPOINTS) is below it. */
export const EDITOR_BASE_W = 1440;
/** The height of a 1440 px laptop window without the browser bar: a shorter window caps the scale. */
export const EDITOR_BASE_H = 760;
/** No more than twice the size, even on a very large screen. */
export const EDITOR_MAX = 2;
export const EDITOR_SCALE_VAR = "--editor-scale";

/** The zoom for a window of this size: 1 up to the reference width, then in proportion, rounded to hundredths. */
export function editorScale(width: number, height: number): number {
  if (!(width > EDITOR_BASE_W) || !(height > 0)) return 1;
  const scale = Math.min(width / EDITOR_BASE_W, height / EDITOR_BASE_H, EDITOR_MAX);
  return Math.max(1, Math.round(scale * 100) / 100);
}

/** Keeps --editor-scale on <html> in step with the window until the returned cleanup runs. */
export function followEditorScale(win: Window = window, root: HTMLElement = win.document.documentElement): () => void {
  let frame = 0;
  let measuredZoomed = false;
  const apply = () => {
    frame = 0;
    const next = String(editorScale(win.innerWidth, win.innerHeight));
    if (root.style.getPropertyValue(EDITOR_SCALE_VAR) === next) return;
    root.style.setProperty(EDITOR_SCALE_VAR, next);
    // What measured the page before the zoom changed (the page breaks, the toolbar fit) measures again; the
    // second pass finds the same value and stops.
    if (next !== "1" || measuredZoomed) win.dispatchEvent(new Event("resize"));
    measuredZoomed = next !== "1";
  };
  // The window, not the zoomed body, drives it: measuring what the zoom changes would feed back into the zoom.
  const onResize = () => { if (!frame) frame = win.requestAnimationFrame(apply); };
  apply();
  win.addEventListener("resize", onResize);
  return () => {
    win.removeEventListener("resize", onResize);
    if (frame) win.cancelAnimationFrame(frame);
    root.style.removeProperty(EDITOR_SCALE_VAR);
  };
}

/** The zoom that applies to this element, so screen px from a rect or a pointer can be turned into its CSS px. */
export function zoomOf(el: Element | null | undefined): number {
  const zoom = (el as (Element & { currentCSSZoom?: number }) | null | undefined)?.currentCSSZoom;
  return typeof zoom === "number" && zoom > 0 ? zoom : 1;
}
