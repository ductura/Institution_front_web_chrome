/**
 * DIZ-POKRET-PRIBADACA (motion package, "Student · od pribadače do odredišta"): once a pin really lands in the
 * side bar, a copy of the small pin mark follows a gentle arc from the button to the new row in 280 ms, and the
 * row then takes the emphasis. The side bar keeps exactly its look. With no visible row (the phone menu closed,
 * a collapsed rail), reduced motion or no Web Animations, only the pin's own state changes in place.
 * A second quick click cancels the flight that is still on its way.
 */

const FLIGHT_MS = 280;
const ARRIVE_MS = 420;
const ARC_PX = 24;
const EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";

let running: { readonly stop: () => void } | null = null;

/** Stops a flight still on its way, leaving no copy behind. */
export function cancelPinFlight(): void {
  running?.stop();
  running = null;
}

function reduced(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The row of `href` in the side bar, only when the person can see it now. */
function visibleRow(href: string): HTMLElement | null {
  const rows = document.querySelectorAll<HTMLElement>("[data-pin-href]");
  for (const row of rows) {
    const own = row.dataset.pinHref ?? "";
    if (own !== href && !own.endsWith(href)) continue;
    const box = row.getBoundingClientRect();
    if (box.width < 1 || box.height < 1) return null;
    if (box.bottom <= 0 || box.top >= window.innerHeight || box.right <= 0 || box.left >= window.innerWidth) return null;
    if (getComputedStyle(row).visibility === "hidden") return null;
    return row;
  }
  return null;
}

function centre(box: DOMRect): { x: number; y: number } {
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

/**
 * Flies the pin mark of `source` to the row of `href`. Call it after the pin is added; the row appears on the
 * next render, so the flight waits one frame and then measures both centres.
 */
export function flyPin(source: HTMLElement, href: string): void {
  cancelPinFlight();
  if (reduced() || typeof Element.prototype.animate !== "function") return;
  let cancelled = false;
  let frame = 0;
  const parts: Array<{ cancel: () => void }> = [];
  let copy: HTMLElement | null = null;
  const stop = () => {
    cancelled = true;
    cancelAnimationFrame(frame);
    for (const part of parts) part.cancel();
    copy?.remove();
  };
  running = { stop };
  frame = requestAnimationFrame(() => {
    if (cancelled || !source.isConnected) return;
    const row = visibleRow(href);
    const mark = source.querySelector<SVGElement | HTMLElement>("svg, img") ?? source;
    if (row === null) return;
    const from = mark.getBoundingClientRect();
    // The row's own mark (the coloured initials of a pin), else its icon, else the row itself.
    const target = row.querySelector<HTMLElement>("[data-tone], svg, img") ?? row;
    const to = target.getBoundingClientRect();
    const a = centre(from);
    const b = centre(to);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (length < 4) return;
    // A gentle arc: the middle lifts off the straight line by at most 24 px, always upwards on screen.
    const lift = Math.min(ARC_PX, length / 4);
    const nx = -dy / length;
    const ny = dx / length;
    const side = ny > 0 ? -1 : 1;
    const steps = 8;
    const frames: Keyframe[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const bend = 4 * t * (1 - t) * lift * side;
      const x = dx * t + nx * bend;
      const y = dy * t + ny * bend;
      const scale = 1 + (to.width / Math.max(from.width, 1) - 1) * t;
      frames.push({ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${scale.toFixed(3)})`, opacity: t > 0.85 ? (1 - t) / 0.15 : 1, offset: t });
    }
    copy = mark.cloneNode(true) as HTMLElement;
    copy.setAttribute("aria-hidden", "true");
    copy.removeAttribute("id");
    Object.assign(copy.style, {
      position: "fixed", left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`,
      margin: "0", pointerEvents: "none", zIndex: "2147483000", filter: "none", opacity: "1", transformOrigin: "center",
    });
    document.body.appendChild(copy);
    const flight = copy.animate(frames, { duration: FLIGHT_MS, easing: EASE, fill: "forwards" });
    parts.push(flight);
    // In the last part the row takes the emphasis.
    const arrive = row.animate(
      [{ backgroundColor: "transparent" }, { backgroundColor: "var(--well, rgba(127,127,127,0.16))" }, { backgroundColor: "transparent" }],
      { duration: ARRIVE_MS, delay: FLIGHT_MS * 0.7, easing: "ease-out" },
    );
    parts.push(arrive);
    flight.finished.then(() => { copy?.remove(); copy = null; }, () => {});
    arrive.finished.then(() => { if (running?.stop === stop) running = null; }, () => {});
  });
}
