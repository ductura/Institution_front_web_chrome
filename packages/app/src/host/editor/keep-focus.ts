// GR-80: a control that answers to Enter often goes away with its own answer (a reply field closes, "Prihvati"
// gives way to the decision, a resolved card leaves the list). The browser then drops the focus to the page, and
// a keyboard user starts over from the top. The focus goes to the nearest card or section that still stands.
const HOLDER = "[data-cid], article, li, section";

/** Watches `root`; returns the undo. */
export function keepFocus(root: HTMLElement): () => void {
  let held: HTMLElement | null = null;
  let holders: HTMLElement[] = [];
  const hold = (event: FocusEvent) => {
    held = event.target as HTMLElement;
    holders = [];
    for (let el = held.parentElement; el && root.contains(el); el = el.parentElement) if (el === root || el.matches(HOLDER)) holders.push(el);
  };
  // A press anywhere else is the person leaving; what goes away later is no longer theirs.
  const left = (event: Event) => { if (!(event.target instanceof Node && root.contains(event.target))) held = null; };
  const moved = (event: FocusEvent) => { if (event.relatedTarget instanceof Node && !root.contains(event.relatedTarget)) held = null; };
  const observer = new MutationObserver(() => {
    if (!held || (held.isConnected && !held.matches(":disabled"))) return;
    const active = root.ownerDocument.activeElement;
    const lost = active === held || active === null || active === root.ownerDocument.body;
    held = null;
    if (!lost) return;
    const next = holders.find((el) => el.isConnected);
    if (!next) return;
    if (!next.hasAttribute("tabindex")) next.setAttribute("tabindex", "-1");
    next.focus();
  });
  root.addEventListener("focusin", hold);
  root.addEventListener("focusout", moved);
  root.ownerDocument.addEventListener("pointerdown", left, true);
  observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"] });
  return () => {
    observer.disconnect();
    root.removeEventListener("focusin", hold);
    root.removeEventListener("focusout", moved);
    root.ownerDocument.removeEventListener("pointerdown", left, true);
  };
}

/** For the `ref` of the element whose focus is kept (React runs the returned undo). */
export const keepFocusRef = (el: HTMLElement | null) => (el ? keepFocus(el) : undefined);
