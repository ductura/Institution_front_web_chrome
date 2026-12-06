// The anchor of an in-text popover: the prototype's openPop(html, rect) takes the rect of the clicked element;
// a mark can wrap over lines, so the rect here is the line at the click (its left edge at the pointer).
export type ClickRect = { left: number; right: number; top: number; bottom: number };

const HALF_LINE = 9;

export function clickRect(event: { clientX: number; clientY: number }): ClickRect {
  return { top: event.clientY - HALF_LINE, left: event.clientX, right: event.clientX, bottom: event.clientY + HALF_LINE };
}
