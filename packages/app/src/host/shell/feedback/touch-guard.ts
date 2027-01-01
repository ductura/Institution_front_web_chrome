import { WRITING } from "./quiet";

/** Small windows that a tap beside them closes. */
const FLOATING = ".lookPopover,[popover],[role=menu],[data-window=popover],[data-center][data-open=true],[role=dialog][data-open=true]";
/** A tap's own mouse events arrive within this time and distance of the finger. */
const LATE = 750, NEAR = 32;

const open = (el: HTMLElement) => {
  if (el.closest("[inert],[hidden]") || el.getClientRects().length === 0) return false;
  if (el.hasAttribute("popover") && (el.popover === "manual" || !el.matches(":popover-open"))) return false;
  const { visibility, position } = getComputedStyle(el);
  return visibility === "visible" && (position === "absolute" || position === "fixed");
};
/** The quick look and the account menu stand open together where both fit. */
const together = (panel: Element, target: Element) => (window.innerWidth >= 760 || window.innerHeight >= 490) &&
  ((panel.matches(".lookPopover") && target.closest("[data-center]") !== null) ||
    (panel.matches("[data-center]") && target.closest(".quickAppearance") !== null));

function beside(target: Element): HTMLElement | undefined {
  if (target.closest("dialog[open]," + WRITING)) return undefined;
  const controls = target.closest("[aria-controls]")?.getAttribute("aria-controls");
  const panels = [...document.querySelectorAll<HTMLElement>(FLOATING)];
  // A tap inside any of them belongs to it, also when another one is open below.
  if (panels.some((panel) => panel.contains(target) && open(panel))) return undefined;
  return panels.reverse().find((panel) => open(panel) && !together(panel, target) && !(panel.id !== "" && controls === panel.id));
}

/** One tap does one thing: a tap that closes a small window does not also press what lies under the finger. */
export function touchGuard(): () => void {
  let tap: { x: number; y: number } | null = null;
  let timer: number | undefined;
  let own = false;
  const forget = () => { window.clearTimeout(timer); tap = null; };
  const swallow = (event: Event) => { if (event.cancelable) event.preventDefault(); event.stopImmediatePropagation(); };
  const near = (at: { clientX: number; clientY: number }) => tap !== null && Math.hypot(at.clientX - tap.x, at.clientY - tap.y) <= NEAR;

  function down(event: PointerEvent) {
    if (own || !event.isPrimary) return;
    forget();
    if (event.pointerType !== "touch" || !(event.target instanceof Element)) return;
    const panel = beside(event.target);
    if (!panel) return;
    tap = { x: event.clientX, y: event.clientY };
    swallow(event);
    if (panel.hasAttribute("popover")) return panel.hidePopover();
    // The windows listen on the document for a press or a click outside; they still get both, aimed at nothing.
    own = true;
    try {
      const at = { bubbles: true, clientX: event.clientX, clientY: event.clientY };
      document.documentElement.dispatchEvent(new PointerEvent("pointerdown", { ...at, pointerType: "touch", isPrimary: true }));
      document.documentElement.dispatchEvent(new MouseEvent("click", at));
    } finally { own = false; }
  }
  function rest(event: Event) {
    if (own || tap === null) return;
    // A held finger keeps its tap; the clock starts when it is lifted.
    if (event.type === "pointerup") { window.clearTimeout(timer); timer = window.setTimeout(forget, LATE); }
    if (event instanceof MouseEvent) {
      // A press from the keyboard or from code is not a part of this tap.
      if (event.type === "click" && event.detail === 0 && !(event instanceof PointerEvent && event.pointerType !== "")) return;
      if (near(event)) swallow(event);
      if (event.type === "click") forget();
    } else {
      const touch = (event as TouchEvent).changedTouches[0];
      if (touch && near(touch)) swallow(event);
    }
  }
  const capture = { capture: true, passive: false } as const;
  const later = ["touchstart", "touchend", "pointerup", "mousedown", "mouseup", "click"];
  window.addEventListener("pointerdown", down, capture);
  for (const type of later) window.addEventListener(type, rest, capture);
  window.addEventListener("keydown", forget, true);
  window.addEventListener("pointercancel", forget, true);
  return () => {
    forget();
    window.removeEventListener("pointerdown", down, capture);
    for (const type of later) window.removeEventListener(type, rest, capture);
    window.removeEventListener("keydown", forget, true);
    window.removeEventListener("pointercancel", forget, true);
  };
}
