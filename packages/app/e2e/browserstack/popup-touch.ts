// Device fixture only. The driver checks close, focus and the next paragraph.
// Observe playback here without suppressing any event the driver needs to see.
export function installPopupTouch(win: Window, fail: (reason: string) => void) {
  const selector = "[data-rp-window] [data-play]";
  const capture = { capture: true, passive: true };
  let pressed: Element | null = null;
  let played = false;
  win.addEventListener("pointerdown", event => {
    pressed = event.isTrusted && event.isPrimary && event.pointerType === "touch" && event.target instanceof Element
      ? event.target.closest(selector) : null;
  }, capture);
  win.addEventListener("pointercancel", () => { pressed = null; }, capture);
  win.addEventListener("click", event => {
    const start = pressed;
    pressed = null;
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    const play = event.target.closest(selector);
    if (play || start) {
      if (play !== start) return fail("missing-play-touch");
      played = true;
    }
    if (!played && event.target.closest('[data-rp-window] button[aria-label="Zatvori"]')) fail("missing-play");
  }, capture);
}
