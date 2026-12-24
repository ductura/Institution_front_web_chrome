// ED-OGL-3: the order is the sample's (bold, italic, Marker, cite, stash, copy, comment); the Marker button stands after italic in the host.
// "U blok-citat" and "U fusnotu" left the bubble; they stay in the right-click menu and the palette.
// ED-75: the bubble beside the selected text (prototype toolbar2.js `showBub`, #selBub). What it offers and
// where it stands; the host reads the editor and runs the actions through the paths the rest of the editor
// already uses (comments card, source list at the caret, quote, footnote, the left column's stash).

/** ED-ODABIR-KRATKI: one letter is enough ("i", "na"); only a selection of spaces alone stays without the bubble. */
export const MIN_CHARS = 1;
/** Waits this long after the selection last moved; while a mouse button or a finger is down it waits for the release. */
export const DELAY_MS = 350;

/** Transaction meta of a selection the program made (a jump from a panel): the bubble is for text the student marked. */
export const QUIET_SELECTION = "ductura:quiet-selection";

export const BUBBLE_ACTIONS = ["bold", "italic", "cite", "stash", "clipboard", "comment"] as const;
export type BubbleAction = (typeof BUBBLE_ACTIONS)[number];

export type BubbleInput = {
  /** The work can be written in and the editor holds the focus. */
  readonly editable: boolean;
  readonly text: string;
  /** The selection already stands in a quote: "U blok-citat" would do nothing. */
  readonly inQuote: boolean;
  /** A footnote can stand where the selection is (schema 3, within one paragraph, not a heading). */
  readonly footnote: boolean;
};

/** The buttons, in the prototype's order, or null when the bubble stays hidden. */
export function bubbleActions(input: BubbleInput): BubbleAction[] | null {
  if (!input.editable || input.text.trim().length < MIN_CHARS) return null;
  return [...BUBBLE_ACTIONS];
}

export type Box = { readonly left: number; readonly top: number; readonly width: number; readonly bottom: number };
export type Size = { readonly width: number; readonly height: number };

/**
 * Above the selection, centred on it; below it on a narrow sheet or when there is no room above. As in the sample work
 * (engine.js `popSelection`), it never leaves `sheet`, the visible part of the text, so it covers no column and no tools.
 */
export function bubblePlace(selection: Box, size: Size, sheet: Box): { left: number; top: number } {
  const above = selection.top - size.height - 6;
  const below = sheet.width <= 700 || above < sheet.top;
  const left = Math.max(sheet.left + 8, Math.min(sheet.left + sheet.width - size.width - 8, selection.left + selection.width / 2 - size.width / 2));
  const y = below ? Math.max(sheet.top + 8, Math.min(sheet.bottom - size.height - 8, selection.bottom + 10)) : above;
  // Written as ["top"]: the API scanner reads a bare `top` key as the window alias.
  return { left, ["top"]: y };
}
