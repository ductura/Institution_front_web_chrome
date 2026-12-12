// ED-KOMENTAR-UZ-TEKST: pure geometry of the comment cards that stand beside the sheet, level with the marked text.
// Nothing here touches the DOM: the host measures, these functions decide.

/** The widest a card beside the sheet gets, in CSS px. */
export const MARGIN_CARD_MAX = 264;
/** Narrower than this a card is unreadable: the comments then stay in the panel. */
export const MARGIN_CARD_MIN = 208;
/** Space between the sheet and a card, and between two stacked cards. */
export const MARGIN_GAP = 16;

/** The width of a card for the free `room` right of the sheet (CSS px), or null when there is no room beside the sheet. */
export function marginCardWidth(room: number): number | null {
  if (!Number.isFinite(room) || room < MARGIN_CARD_MIN) return null;
  return Math.min(MARGIN_CARD_MAX, Math.floor(room));
}

/** Free room right of the sheet: from its right edge to the stage's right edge, less the gap to the sheet. */
export function roomRightOfSheet(sheetRight: number, stageRight: number): number {
  return stageRight - sheetRight - MARGIN_GAP;
}

export type StackItem = { readonly id: string; readonly anchorTop: number; readonly height: number };

/**
 * The top of each card: level with its anchor, and when that would overlap the card above it, pushed down
 * under that card. Order of the text decides (anchor top, then id), never the order given.
 */
export function stackTops(items: readonly StackItem[], gap: number = MARGIN_GAP / 2): ReadonlyMap<string, number> {
  const sorted = [...items].sort((a, b) => a.anchorTop - b.anchorTop || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const tops = new Map<string, number>();
  let floor = Number.NEGATIVE_INFINITY;
  for (const item of sorted) {
    const top = Math.max(item.anchorTop, floor);
    tops.set(item.id, top);
    floor = top + Math.max(0, item.height) + gap;
  }
  return tops;
}

/** The marked text, short: whitespace collapsed, cut at `max` characters with an ellipsis. */
export function shortQuote(text: string, max = 72): string {
  const flat = text.replace(/\s+/gu, " ").trim();
  const chars = [...flat];
  if (chars.length <= max) return flat;
  return `${chars.slice(0, Math.max(1, max - 1)).join("").trimEnd()}…`;
}
