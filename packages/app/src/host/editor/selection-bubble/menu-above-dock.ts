// The phone's bottom dock covers the foot of the window, so the right-click menu stands above it and scrolls when the
// room is short. All numbers are viewport pixels; ContextMenu turns them into its own.
import { cssZoomOf, type MenuPoint } from "@ductura/ui";

const MARGIN = 8;

export function menuAboveDock(at: MenuPoint, size: { width: number; height: number }, viewport: { width: number; height: number },
  floor: number, header: number): MenuPoint & { maxHeight?: number } {
  const upper = Math.max(MARGIN, header);
  const room = floor - MARGIN - upper;
  const fit = (start: number, length: number, end: number, least: number) =>
    Math.max(least, Math.min(start + length + MARGIN > end ? start - length : start, end - length - MARGIN));
  const point = { x: fit(at.x, size.width, viewport.width, MARGIN), y: fit(at.y, size.height, floor, upper) };
  return size.height > room ? { ...point, maxHeight: Math.max(0, room) } : point;
}

export function placeAboveDock(sheet: Element, at: MenuPoint) {
  return (size: { width: number; height: number }, viewport: { width: number; height: number }) => {
    const dock = document.querySelector('[data-student-dock=""]')?.getBoundingClientRect();
    const header = Number.parseFloat(getComputedStyle(sheet).getPropertyValue("--work-header-height"));
    return menuAboveDock(at, size, viewport, dock && dock.height > 0 ? dock.y : viewport.height,
      Number.isFinite(header) ? header * cssZoomOf(sheet) : 0);
  };
}
