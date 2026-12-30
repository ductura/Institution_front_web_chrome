// Device fixture only. Keep the primary contact inside its original popup even
// when Safari targets the compatibility click at a newly exposed control.
export function installPopupTouch(win: Window, fail: (reason: string) => void) {
  type Contact = { panel: Element; id: number; x: number; y: number };
  let contact: Contact | undefined;
  let timer: number | undefined;
  const reset = () => { win.clearTimeout(timer); contact = undefined; };
  const expire = () => { win.clearTimeout(timer); timer = win.setTimeout(reset, 750); };
  const capture = { capture: true, passive: false };
  const foreign = (event: Event) => contact && (!contact.panel.isConnected ||
    !(event.target instanceof Node && contact.panel.contains(event.target)));
  function cancel(event: Event) {
    if (event.cancelable) event.preventDefault();
    event.stopImmediatePropagation();
  }
  win.addEventListener("pointerdown", event => {
    if (!event.isPrimary) return;
    reset();
    if (event.pointerType !== "touch" || !(event.target instanceof Element)) return;
    const panel = event.target.closest('[role="dialog"],dialog[open],[popover]:popover-open,[role="menu"]');
    if (panel) contact = { panel, id: event.pointerId, x: event.clientX, y: event.clientY };
  }, capture);
  win.addEventListener("pointercancel", event => { if (contact?.id === event.pointerId) reset(); }, true);
  win.addEventListener("pointerup", event => {
    if (!contact || contact.id !== event.pointerId) return;
    contact.x = event.clientX;
    contact.y = event.clientY;
    expire();
    if (foreign(event)) cancel(event);
  }, capture);
  for (const name of ["touchstart", "touchend"] as const) {
    win.addEventListener(name, event => {
      const touch = event.changedTouches[0];
      if (!contact || !touch || event.touches.length > 1 || event.changedTouches.length !== 1) return;
      if (Math.hypot(touch.clientX - contact.x, touch.clientY - contact.y) <= 32 && foreign(event)) cancel(event);
    }, capture);
  }
  for (const name of ["mousedown", "mouseup", "click"] as const) {
    win.addEventListener(name, event => {
      if (!contact || (name === "click" && !event.detail && !("pointerType" in event && event.pointerType))) return;
      if (event instanceof PointerEvent && event.pointerType === "touch" && event.pointerId > 0 && event.pointerId !== contact.id) return;
      if (Math.hypot(event.clientX - contact.x, event.clientY - contact.y) > 32) return;
      if (foreign(event)) cancel(event);
      if (name === "click") expire();
    }, capture);
  }
  win.addEventListener("pagehide", reset);
  win.addEventListener("keydown", reset, true);

  // Independent observer after the guard. The existing physical run taps play,
  // closes the player and then opens sentence history with a fresh tap.
  const sheet = "[data-rp-window]";
  const close = sheet + ' button[aria-label="Zatvori"]';
  let origin: Element | null = null;
  let played = false;
  let pressedClose = false;
  let closed = false;
  win.addEventListener("pointerdown", event => {
    if (!event.isTrusted || !event.isPrimary || !(event.target instanceof Element)) return;
    origin = event.pointerType === "touch" ? event.target.closest(sheet) : null;
    pressedClose = !!origin && !!event.target.closest(close);
  }, true);
  win.addEventListener("pointercancel", () => { origin = null; pressedClose = false; }, true);
  win.addEventListener("click", event => {
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    if (origin && !origin.contains(event.target)) return fail("background-click");
    if (origin && event.target.closest(sheet + " [data-play]")) played = true;
    if (event.target.closest(close)) {
      if (!played || !pressedClose) return fail("missing-touch");
      closed = true;
    }
    if (event.target.closest("[data-tracks]") && !closed) fail("missing-close");
  }, true);
}
