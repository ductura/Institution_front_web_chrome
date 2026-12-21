const activeReturns = new WeakMap<HTMLElement, () => void>();

export function stopReturningToNote(root: HTMLElement): void {
  activeReturns.get(root)?.();
}

/** Restrict navigation to the editor that produced this list. A delayed render
 * must never send the reader to a different citation with the same number. */
export function returnToNote(root: HTMLElement, number: number, total: number): boolean {
  const marks = root.querySelectorAll<HTMLElement>("span[data-citation], span[data-footnote]");
  const mark = marks[number - 1];
  if (!mark?.isConnected || marks.length !== total) return false;
  stopReturningToNote(root);
  if (!mark.hasAttribute("tabindex")) {
    mark.tabIndex = -1;
    mark.addEventListener("blur", () => {
      if (mark.getAttribute("tabindex") === "-1") mark.removeAttribute("tabindex");
    }, { once: true });
  }
  mark.focus({ preventScroll: true });
  const reveal = () => mark.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
  reveal();
  // Rotation can put the old centre below the shorter screen. Follow only the
  // active jump and stop as soon as the reader starts navigating independently.
  const doc = mark.ownerDocument;
  const win = doc.defaultView;
  if (win && doc.activeElement === mark && typeof win.ResizeObserver === "function") {
    let width = win.innerWidth;
    const controller = new win.AbortController();
    const observer = new win.ResizeObserver(() => {
      if (!mark.isConnected || doc.activeElement !== mark) return stop();
      if (width === win.innerWidth) return;
      width = win.innerWidth;
      reveal();
    });
    function stop() {
      controller.abort();
      observer.disconnect();
      if (activeReturns.get(root) === stop) activeReturns.delete(root);
    }
    const options = { signal: controller.signal, passive: true, capture: true };
    mark.addEventListener("blur", stop, options);
    for (const event of ["pointerdown", "wheel", "keydown"]) doc.addEventListener(event, stop, options);
    activeReturns.set(root, stop);
    observer.observe(doc.documentElement);
  }
  return true;
}
