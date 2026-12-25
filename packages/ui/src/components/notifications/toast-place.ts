// Where the short card may stand. Phone: at the bottom. Computer: the empty part of the rail above its foot, or beside a rail
// that is collapsed or full. `null` means there is no fair place now, so only the number on the bell tells.

const EDGE = 10;
const GAP = 8;
const PHONE = "(max-width: 640.98px)";
const EDITABLE = 'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]), textarea, select, [contenteditable]:not([contenteditable="false"])';

type Box = { left: number; top: number; right: number; bottom: number };

const visible = (node: Element) => node.checkVisibility?.({ visibilityProperty: true }) !== false;
const meet = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** What already lies under the card: something to press in the rail, or a floating or sticky layer such as a confirmation or a bar of buttons. */
function under(card: HTMLElement, box: Box, rail: Element | null): { full: boolean; layer: DOMRect | null } {
  let layer: DOMRect | null = null;
  let full = false;
  if (document.elementsFromPoint === undefined) return { full, layer };
  for (const share of [0.05, 0.25, 0.5, 0.75, 0.95]) for (const y of [box.top + 2, (box.top + box.bottom) / 2, box.bottom - 2]) {
    for (const hit of document.elementsFromPoint(box.left + (box.right - box.left) * share, y)) {
      if (card.contains(hit)) continue;
      if (rail?.contains(hit)) {
        full ||= hit.closest("a, button, input") !== null;
        break;
      }
      let node: Element | null = hit;
      while (node !== null && !/fixed|sticky/.test(getComputedStyle(node).position)) node = node.parentElement;
      if (node === null || (rail !== null && node.contains(rail))) continue;
      const rect = node.getBoundingClientRect();
      if (layer === null || rect.top < layer.top) layer = rect;
    }
  }
  return { full, layer };
}

export type ToastSpot = { place: "bottom" | "rail" | "beside"; left?: number; width?: number; bottom?: number };

export function toastSpot(card: HTMLElement, bell: HTMLElement | null): ToastSpot | null {
  if (bell === null || !visible(bell) || document.querySelector('[data-tool="focus"][data-focus-on]') !== null) return null;
  if ([...document.querySelectorAll('[aria-modal="true"], dialog[open]')].some((node) => visible(node) && meet(node.getBoundingClientRect(), { top: 0, left: 0, right: innerWidth, bottom: innerHeight }))) return null;
  const phone = window.matchMedia(PHONE).matches;
  const field = document.activeElement?.closest(EDITABLE) ?? null;
  if (phone && field !== null) return null;

  const foot = bell.parentElement?.parentElement ?? null;
  const rect = foot?.getBoundingClientRect();
  const inRail = !phone && rect !== undefined && rect.width > 0 && rect.width < 400 && rect.top > innerHeight / 2;
  const rail = foot?.closest("aside, nav, header") ?? foot;
  const scale = card.currentCSSZoom ?? 1;
  const height = card.getBoundingClientRect().height;
  const settle = (spot: ToastSpot): ToastSpot | "full" | null => {
    card.dataset.place = spot.place;
    const style = getComputedStyle(card);
    const left = spot.left ?? (parseFloat(style.left) || 0) * scale;
    const width = spot.width ?? (parseFloat(style.width) || 0) * scale;
    const base = spot.bottom ?? (parseFloat(style.bottom) || 0) * scale;
    const boxAt = (bottom: number): Box => ({ top: innerHeight - bottom - height, bottom: innerHeight - bottom, left, right: left + width });
    const found = under(card, boxAt(base), rail);
    if (spot.place === "rail" && (found.full || boxAt(base).top < EDGE)) return "full";
    let bottom = base;
    if (found.layer !== null) {
      if (found.layer.height > innerHeight / 3) return null;
      bottom = innerHeight - found.layer.top + GAP;
    }
    if (field !== null && meet(boxAt(bottom), field.getBoundingClientRect())) return null;
    return bottom === base ? spot : { ...spot, bottom };
  };

  if (inRail) {
    const inside = rect.width > 120 ? settle({ place: "rail", left: rect.left, width: rect.width, bottom: innerHeight - rect.top + GAP }) : "full";
    if (inside !== "full") return inside;
    const beside = settle({ place: "beside", left: rect.right + 14, width: 300, bottom: Math.max(EDGE, innerHeight - bell.getBoundingClientRect().bottom) });
    return beside === "full" ? null : beside;
  }
  const bottom = settle({ place: "bottom" });
  return bottom === "full" ? null : bottom;
}
