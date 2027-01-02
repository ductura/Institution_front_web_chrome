import { useEffect } from "react";

/** A downward swipe from the top of a mobile panel uses its existing dismiss action. */
export function usePanelSwipe() {
  useEffect(() => {
    const selector = 'dialog[open], [role="dialog"], [data-sheet], .appearancePanel';
    let start: { panel: HTMLElement; x: number; y: number; id: number } | undefined;
    function begin(event: TouchEvent) {
      start = undefined;
      if (event.touches.length !== 1 || window.innerWidth >= 768 || !(event.target instanceof Element)) return;
      const panel = event.target.closest<HTMLElement>(selector);
      const touch = event.touches[0];
      if (!panel || !touch || panel.scrollTop > 0 || event.target.closest("a, button, input, select, textarea, [contenteditable], [role=slider]")) return;
      if (touch.clientY - panel.getBoundingClientRect().top <= 64)
        start = { panel, x: touch.clientX, y: touch.clientY, id: touch.identifier };
    }
    function cancel() { start = undefined; }
    function end(event: TouchEvent) {
      const touch = event.changedTouches[0], from = start;
      cancel();
      if (!from || !touch || from.id !== touch.identifier || !from.panel.isConnected || from.panel.scrollTop > 0) return;
      const distance = parseFloat(getComputedStyle(from.panel).getPropertyValue("--app-swipe"));
      if (Math.abs(touch.clientX - from.x) >= 45 || !(touch.clientY - from.y >= distance)) return;
      const close = from.panel.querySelector<HTMLButtonElement>('button[data-dismiss]:enabled:not([aria-disabled=true])');
      if (close && close.closest(selector) === from.panel && close.getClientRects().length) close.click();
    }
    document.addEventListener("touchstart", begin, { passive: true });
    document.addEventListener("touchcancel", cancel);
    document.addEventListener("touchend", end);
    return () => {
      document.removeEventListener("touchstart", begin);
      document.removeEventListener("touchcancel", cancel);
      document.removeEventListener("touchend", end);
    };
  }, []);
}
