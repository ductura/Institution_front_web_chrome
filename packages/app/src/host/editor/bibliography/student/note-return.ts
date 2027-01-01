const activeReturns = new WeakMap<HTMLElement, () => void>();

export function stopReturningToNote(root: HTMLElement): void {
  activeReturns.get(root)?.();
}

/** Restrict navigation to the editor that produced this list. A delayed render
 * must never send the reader to a different citation with the same number. */
export function returnToNote(root: HTMLElement, number: number, total: number, selector = "span[data-citation], span[data-footnote]"): boolean {
  const marks = root.querySelectorAll<HTMLElement>(selector);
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
  // Rotation can put the old centre below the shorter screen, and the sheet may
  // reflow only after the window already has its new width, so its own size counts
  // too. Follow only the active jump and stop as soon as the reader starts
  // navigating independently.
  const doc = mark.ownerDocument;
  const win = doc.defaultView;
  if (win && doc.activeElement === mark && typeof win.ResizeObserver === "function") {
    const measure = () => [win.innerWidth, win.innerHeight, root.offsetWidth, root.offsetHeight].join();
    let size = measure();
    const controller = new win.AbortController();
    const observer = new win.ResizeObserver(() => {
      if (!mark.isConnected || doc.activeElement !== mark) return stop();
      if (size === measure()) return;
      size = measure();
      reveal();
    });
    function stop() {
      controller.abort();
      observer.disconnect();
      if (activeReturns.get(root) === stop) activeReturns.delete(root);
    }
    const options = { signal: controller.signal, passive: true, capture: true };
    mark.addEventListener("blur", stop, options);
    // A scroll without a new size is somebody else's (a screen reader, a link, another command): once the mark
    // has left the screen, the next redraw must not pull the reader back to it.
    doc.addEventListener("scroll", () => {
      const at = mark.getBoundingClientRect();
      if (size === measure() && (at.bottom < 0 || at.top > win.innerHeight)) stop();
    }, options);
    for (const event of ["pointerdown", "wheel", "keydown"]) doc.addEventListener(event, stop, options);
    activeReturns.set(root, stop);
    observer.observe(doc.documentElement);
    observer.observe(root);
  }
  return true;
}
