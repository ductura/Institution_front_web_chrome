// The right-click menu stays inside the sheet's scrolling area, under the toolbar and above the status bar and the
// phone's dock, and scrolls when the room is short. All numbers are viewport pixels; ContextMenu turns them into its own.
import { cssZoomOf, type MenuPoint } from "@ductura/ui";

const MARGIN = 8;
/** Below this the area is too short for a usable menu (a phone with the keyboard up): the window is used instead. */
const LEAST_ROOM = 160;

/** The nearest scrolling box around the sheet, when it is tall enough to hold the menu. */
function areaOf(sheet: Element): DOMRect | null {
  for (let box = sheet.parentElement; box; box = box.parentElement) {
    if (!/auto|scroll/.test(getComputedStyle(box).overflowY)) continue;
    const rect = box.getBoundingClientRect();
    return rect.height >= LEAST_ROOM ? rect : null;
  }
  return null;
}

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
    const area = areaOf(sheet);
    const floor = dock && dock.height > 0 ? dock.y : viewport.height;
    return menuAboveDock(at, size, viewport, Math.min(floor, area?.bottom ?? floor),
      Math.max(Number.isFinite(header) ? header * cssZoomOf(sheet) : 0, area?.top ?? 0));
  };
}
