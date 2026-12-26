/**
 * Pure keyboard and layout logic of the editor toolbar and its menus (FE-D5,
 * design editor-v11: "Više ▾" and "Prikaz ▾"; WAI-ARIA toolbar and menu
 * button patterns). No DOM here, so every key is unit-tested.
 */

import { closeHistory } from "@tiptap/pm/history";
import { TextSelection } from "@tiptap/pm/state";

import { appChange, asCarry, type Carry } from "./origin/origin-tracker";

/** Roving focus among the toolbar's own buttons; -1 for a key it ignores. */
export function rovingIndex(key: string, at: number, count: number): number {
  if (count <= 0 || at < 0) return -1;
  switch (key) {
    case "ArrowRight": return (at + 1) % count;
    case "ArrowLeft": return (at - 1 + count) % count;
    case "Home": return 0;
    case "End": return count - 1;
    default: return -1;
  }
}

/**
 * A key on a menu button: which item the menu opens on, or null. Enter and
 * Space are left to the button's own click, which opens on the first item,
 * so one key press never both opens and closes.
 */
export function openerKey(key: string): "first" | "last" | null {
  if (key === "ArrowDown") return "first";
  if (key === "ArrowUp") return "last";
  return null;
}

export type MenuKeyAction = { kind: "move"; to: number } | { kind: "close" } | null;

/**
 * A key inside an open menu with `count` items, focus on item `at`. Enter and
 * Space are the item's own click; Tab leaves and the blur closes the menu.
 */
export function menuKey(key: string, at: number, count: number): MenuKeyAction {
  if (key === "Escape") return { kind: "close" };
  if (count <= 0) return null;
  switch (key) {
    case "ArrowDown": return { kind: "move", to: (at + 1) % count };
    case "ArrowUp": return { kind: "move", to: (at - 1 + count) % count };
    case "Home": return { kind: "move", to: 0 };
    case "End": return { kind: "move", to: count - 1 };
    default: return null;
  }
}

/**
 * The order in which tools leave the toolbar for "Više" when it is too narrow
 * (WEB-15, E§3.6 toolbar2 priorities, smallest first: Ponovi 20, Blok-citat
 * 24, Popis 25). The block style never collapses (prototype), and undo, bold
 * and italic stay on the toolbar: a phone has no keyboard shortcut for undo.
 */
export const COLLAPSE_ORDER = ["redo", "quote", "bulletItem"] as const;

export const MAX_COLLAPSED = COLLAPSE_ORDER.length;

/** Splits the tools, kept in toolbar order, into shown and moved to "Više". */
export function splitTools<T extends { key: string }>(
  tools: readonly T[],
  collapsed: number,
): { shown: T[]; more: T[] } {
  const n = Math.max(0, Math.min(collapsed, MAX_COLLAPSED));
  const out = new Set<string>(COLLAPSE_ORDER.slice(0, n));
  return {
    shown: tools.filter((tool) => !out.has(tool.key)),
    more: tools.filter((tool) => out.has(tool.key)),
  };
}

// WEB-6C (E§3.3, E§3.6): the toolbar's menus Umetni, Pretvori, Izvezi and
// "Posebni znak". Data and commands only; the labels live in messages.hr.

/** The prototype's special characters, in its order (U+00A0 is the last). */
export const SPECIAL_CHARS = [
  "„", "”", "‚", "’", "»", "«", "–", "…", "°", "×", "±", "≤", "≥", "≠", "≈",
  "§", "€", "‰", "†", "µ", "α", "β", "χ", "²", "³", "½", "→", " ", "\u00ad", "\u2011",
] as const;

export const RECENT_MAX = 7;
const RECENT_KEY = "ductura.editor.chars";

/** The character first, the rest in order, without a repeat, at most seven. */
export function pushRecent(recent: readonly string[], ch: string): string[] {
  return [ch, ...recent.filter((c) => c !== ch)].slice(0, RECENT_MAX);
}

/** A non-breaking space is drawn as ⎵, as in the prototype; a soft hyphen has no shape of its own. */
export const glyphOf = (ch: string): string => (ch === "\u00a0" ? "⎵" : ch === "\u00ad" ? "¬" : ch);

/** Recent characters from this browser; empty when storage is not there. */
export function readRecent(): string[] {
  try {
    const parsed: unknown = JSON.parse(globalThis.localStorage?.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.filter((c): c is string => typeof c === "string" && (SPECIAL_CHARS as readonly string[]).includes(c)).slice(0, RECENT_MAX)
      : [];
  } catch {
    return [];
  }
}

export function writeRecent(recent: readonly string[]): void {
  try {
    globalThis.localStorage?.setItem(RECENT_KEY, JSON.stringify(recent));
  } catch {
    // Without storage the characters still work; only the recent list is lost.
  }
}

/** The one editor surface the commands below need (a Tiptap editor fits). */
type Writable = {
  isDestroyed: boolean;
  isEditable: boolean;
  isActive: (name: string) => boolean;
  state: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  getText: () => string;
  chain: () => any; // eslint-disable-line @typescript-eslint/no-explicit-any
};

const writable = (e: Writable | null): e is Writable => !!e && !e.isDestroyed && e.isEditable;

/** Plain text at the caret, over the selection, as typing does; no HTML is parsed. */
const typeAt = (editor: Writable, text: string): boolean => {
  // A character or placeholder of the application's menu: no kind of origin (ORIG-VRSTA-WEB).
  editor.chain().focus().command(appChange()).command(({ tr }: { tr: { insertText: (t: string) => unknown } }) => {
    tr.insertText(text);
    return true;
  }).run();
  return true;
};

/** Types the character at the caret, or over the selection. */
export function insertChar(editor: Writable | null, ch: string): boolean {
  if (!writable(editor) || !(SPECIAL_CHARS as readonly string[]).includes(ch)) return false;
  return typeAt(editor, ch);
}

/** The prototype's "Za provjeru": a [?] mark to come back to. */
export function insertHole(editor: Writable | null): boolean {
  if (!writable(editor)) return false;
  return typeAt(editor, "[?] ");
}

const QUOTE_PAIRS = [["„", "”"], ["„", "“"], ["“", "”"], ["»", "«"], ["«", "»"], ["\"", "\""]] as const;

/** `text` without the quotation marks around it, as [start, end); only a pair that belongs together goes ("a" i "b" stays). */
export function insideQuotes(text: string): { from: number; to: number } {
  const from = text.length - text.trimStart().length;
  const to = text.trimEnd().length;
  for (const [open, close] of QUOTE_PAIRS) {
    if (to - from < 3 || text[from] !== open || text[to - 1] !== close) continue;
    let depth = 0;
    for (const char of text.slice(from + 1, to - 1)) {
      if (char === close) depth -= 1;
      else if (char === open) depth += 1;
      if (depth < 0) break;
    }
    if (depth === 0) return { from: from + 1, to: to - 1 };
  }
  return { from, to };
}

/**
 * Selection into a quote, or the quote back into a paragraph; false when already so. ED-POB-76: the one "U blok-citat"
 * of the toolbar, the right click and the palette. The quoted text stays where it stood and loses the quotation marks
 * around it, as a block quote has none.
 */
export function convertBlock(editor: Writable | null, to: "quote" | "paragraph"): boolean {
  if (!writable(editor) || editor.isActive("quote") === (to === "quote")) return false;
  // E§3.3 toQuote: a part of a paragraph becomes a quote of its own; the prose around it stays.
  const { $from, $to, empty } = editor.state.selection;
  const { paragraph, quote } = editor.state.schema.nodes;
  const inOne = to === "quote" && !empty && $from.sameParent($to) && $from.parent.type === paragraph;
  // One character stands for a citation or a footnote, so places in the text are places in the paragraph.
  const line: string = inOne ? $from.parent.textBetween(0, $from.parent.content.size, "", "\ufffc") : "";
  const inside = insideQuotes(line.slice($from.parentOffset, $to.parentOffset));
  const start = $from.parentOffset + inside.from;
  const end = $from.parentOffset + inside.to;
  if (inOne && end <= start) return false; // Spaces alone are nothing to quote.
  const partial = inOne && (start > 0 || end < line.length);
  if (!partial) {
    editor.chain().focus().toggleNode("quote", "paragraph").run();
    return true;
  }
  editor.chain().focus().command(({ tr }: { tr: any }) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    const parent = $from.parent;
    const at = $from.before();
    // The prose around it; spaces alone make no paragraph, and the one after the quote does not start with a space.
    const after = line.slice($to.parentOffset);
    const prose = [
      { from: 0, to: $from.parentOffset },
      { from: line.length - after.trimStart().length, to: line.length },
    ].map(({ from, to: until }) => (line.slice(from, until).trim() === "" ? null : { from, to: until }));
    const cut = (span: { from: number; to: number }, type: any, attrs: unknown) => ({ from: span.from, block: type.create(attrs, parent.content.cut(span.from, span.to)) }); // eslint-disable-line @typescript-eslint/no-explicit-any
    const parts = [
      ...(prose[0] ? [cut(prose[0], paragraph, parent.attrs)] : []),
      cut({ from: start, to: end }, quote, prose[0] || prose[1] ? null : parent.attrs),
      ...(prose[1] ? [cut(prose[1], paragraph, parent.attrs)] : []),
    ];
    const blocks = parts.map(({ block }) => block);
    tr.replaceWith(at, $from.after(), blocks);
    // Every part keeps the text it had, and with it its kinds (ORIG-PREMJESTI-WEB).
    const moved: Carry[] = [];
    let target = at;
    for (const { from, block } of parts) {
      moved.push({ from: at + 1 + from, to: at + 1 + from + block.content.size, at: target + 1 });
      target += block.nodeSize;
      if (block.type === quote) tr.setSelection(TextSelection.create(tr.doc, target - 1));
    }
    // A step of its own for Ctrl+Z, also right after typing.
    asCarry(closeHistory(tr), moved);
    return true;
  }).run();
  return true;
}

/** "Kopiraj tekst rada": plain text of the sheet; false when the browser refuses. */
export async function copyText(editor: Writable | null): Promise<boolean> {
  if (!editor || editor.isDestroyed) return false;
  try {
    await globalThis.navigator.clipboard.writeText(editor.getText());
    return true;
  } catch {
    return false;
  }
}
