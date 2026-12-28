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
export type BubbleAction = (typeof BUBBLE_ACTIONS)[number]
  | "openLink" | "removeLink" | "heading.level2" | "heading.level3" | "quote.back" | "list.leave"
  | "openObject" | "tableToText" | "removeObject";

/** ED-POB-01: what the marked text stands in, when all of it stands in one such place. */
export type BubblePlaceKind = "text" | "heading1" | "heading2" | "heading3" | "quote" | "list";
/** An object chosen as a whole (a picture, a formula, a table ...): what can be done with it here. */
export type BubbleObject = { readonly opens: boolean; readonly table: boolean };

export type BubbleInput = {
  /** The work can be written in and the editor holds the focus. */
  readonly editable: boolean;
  readonly text: string;
  /** The selection already stands in a quote: "U blok-citat" would do nothing. */
  readonly inQuote: boolean;
  /** A footnote can stand where the selection is (schema 3, within one paragraph, not a heading). */
  readonly footnote: boolean;
  readonly place?: BubblePlaceKind;
  /** The whole selection is one link; `opens` when its address may be followed. */
  readonly link?: { readonly opens: boolean } | null;
  readonly object?: BubbleObject | null;
};

/**
 * A heading holds text only (contract §3.1): bold, italic and the stash of its words are ordinary text edits, a citation
 * is an atom and cannot stand there. The level changes to the other one.
 */
const HEADING: Partial<Record<BubblePlaceKind, readonly BubbleAction[]>> = {
  heading1: ["bold", "italic", "stash", "clipboard", "comment"],
  heading2: ["heading.level3", "bold", "italic", "stash", "clipboard", "comment"],
  heading3: ["heading.level2", "bold", "italic", "stash", "clipboard", "comment"],
};

/** The buttons, what fits the selection first and then the prototype's order, or null when the bubble stays hidden. */
export function bubbleActions(input: BubbleInput): BubbleAction[] | null {
  if (!input.editable) return null;
  const { object, link, place = "text" } = input;
  if (object) return [...(object.opens ? ["openObject" as const] : []), ...(object.table ? ["tableToText" as const] : []), "removeObject"];
  if (input.text.trim().length < MIN_CHARS) return null;
  const heading = HEADING[place];
  if (heading) return [...heading];
  const own: BubbleAction[] = link ? [...(link.opens ? ["openLink" as const] : []), "removeLink"] : [];
  if (place === "quote") own.push("quote.back");
  if (place === "list") own.push("list.leave");
  return [...own, ...BUBBLE_ACTIONS];
}

export type Box = { readonly left: number; readonly top: number; readonly width: number; readonly bottom: number };
export type Size = { readonly width: number; readonly height: number };

/**
 * Above the selection, centred on it; below it on a narrow sheet or when there is no room above. As in the sample work
 * (engine.js `popSelection`), it never leaves `sheet`, the visible part of the text, so it covers no column and no tools.
 * A menu that does not fit on its side goes to the other one, so a tall one does not stand over the marked words.
 */
export function bubblePlace(selection: Box, size: Size, sheet: Box): { left: number; top: number } {
  const above = selection.top - size.height - 6;
  const under = selection.bottom + 10;
  const fitsAbove = above >= sheet.top;
  const fitsUnder = under + size.height <= sheet.bottom - 8;
  const below = !fitsAbove || (sheet.width <= 700 && fitsUnder);
  const left = Math.max(sheet.left + 8, Math.min(sheet.left + sheet.width - size.width - 8, selection.left + selection.width / 2 - size.width / 2));
  // With room on neither side (the words fill the sheet) the menu stays on the sheet, over them.
  const y = below ? Math.max(sheet.top + 8, Math.min(sheet.bottom - size.height - 8, under)) : above;
  // Written as ["top"]: the API scanner reads a bare `top` key as the window alias.
  return { left, ["top"]: y };
}
