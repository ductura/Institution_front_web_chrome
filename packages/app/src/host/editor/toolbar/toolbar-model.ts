// WEB-1601 (M5.2, DAN-211, DAN-214): the toolbar of the editor shell as data.
// The host holds no editor of its own: the shell hands in what the editor can
// do and what state it is in, and this file turns that into the groups the
// @ductura/ui toolbar draws, the outline and the progress against the range.
import { bodyWordCount, editorToolbarHr as t, type EditorToolbarGroup, type OutlineEntry, type ProgressBlock, type WordRange } from "@ductura/ui";

import { createElement, Fragment } from "react";

import { textLookHr } from "./text-look.messages.hr";
import { toolbarBehaviourHr } from "./messages.hr";
import { toolbarAriaShortcut } from "./tool-tip";

export type BlockStyle = "paragraph" | "heading1" | "heading2" | "heading3";

/** What the editor reports about the selection. */
export type ToolbarState = {
  canUndo: boolean;
  canRedo: boolean;
  /** The one block style of the selection, or null when it has none (inside a list item or a quote). */
  block: BlockStyle | null;
  bold: boolean;
  italic: boolean;
  underline?: boolean;
  /** ED-OGL-17: the marks of Precrtano, Indeks and Eksponent, and which of the four tools cannot run here. */
  strike?: boolean;
  /** ED-POB-113 and ED-POB-114.b: whether the selection has a line of its own kind, or a text color. */
  underlineStyle?: boolean;
  textColor?: boolean;
  sub?: boolean;
  sup?: boolean;
  /** ED-POB-100: a look was taken and waits for its place. */
  look?: boolean;
  formatOff?: Partial<Record<"strike" | "sub" | "sup" | "clean" | "underlineStyle" | "textColor" | "textColorLast", boolean>>;
  bulletList: boolean;
  numberedList: boolean;
  quote: boolean;
  /** No editor yet (the journal is still being read) or a read-only work. */
  editable: boolean;
};

/** What the toolbar may ask the editor to do. */
export type ToolbarCommands = {
  undo(): void;
  redo(): void;
  setBlock(style: BlockStyle): void;
  toggleBold(): void;
  toggleItalic(): void;
  toggleUnderline?(): void;
  /** ED-OGL-17: given only where the work's schema has the mark (strike v5; sub and sup v4 and v5). */
  toggleStrike?(): void;
  /** ED-POB-113 and ED-POB-114.b, v5 only; the last color only once one was picked. */
  openUnderlineStyle?(): void;
  openTextColor?(): void;
  applyLastTextColor?(): void;
  toggleSub?(): void;
  toggleSup?(): void;
  clearFormatting?(): void;
  /** ED-POB-100: takes the look here and gives it where the student points next. */
  carryLook?(): void;
  toggleBulletList(): void;
  toggleNumberedList(): void;
  toggleQuote(): void;
  /** ED-OGL-12: opens the sample's "Stil odlomka" dialog; with it the style control is a button, not a select. */
  openStyle?(): void;
};

const BLOCK_OPTIONS: readonly { value: BlockStyle; label: string }[] = [
  { value: "paragraph", label: t.paragraph }, { value: "heading1", label: t.heading1 },
  { value: "heading2", label: t.heading2 }, { value: "heading3", label: t.heading3 },
];

/** The name the style button shows: the current style, or "Stil odlomka" where the selection has none. */
export function blockLabel(block: BlockStyle | null): string {
  return BLOCK_OPTIONS.find((o) => o.value === block)?.label ?? t.blockStyle;
}

// The sample's ChevronDown at 13 px (public/ogledni-rad/vendor/icons.js, Lucide, see vendor/lucide-LICENSE.txt).
const chevronDown = createElement("svg", { width: 13, height: 13, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, createElement("path", { d: "m6 9 6 6 6-6" }));
/** The style button's face: the style's name and the sample's arrow, as its "Tekst" button. */
export const styleButtonVisual = (name: string) => createElement(Fragment, null, name, chevronDown);

export function toolbarGroups(state: ToolbarState, run: ToolbarCommands, mac = false): EditorToolbarGroup[] {
  // WEB-1908: the keys come from the one shortcut definition the list is drawn from.
  const keysOf = (id: string) => toolbarAriaShortcut(id, mac);
  const off = !state.editable;
  return [
    { id: "history", label: t.history, actions: [
      { id: "undo", label: t.undo, icon: "undo", disabled: off || !state.canUndo, shortcut: keysOf("undo"), onSelect: run.undo },
      { id: "redo", label: t.redo, icon: "redo", disabled: off || !state.canRedo, shortcut: keysOf("redo"), onSelect: run.redo },
    ] },
    // The paragraph style is one select (the prototype's #blockStyle). Inside a list item or a quote the selection has
    // no style (block is null): the select then shows a disabled "—" and nothing is claimed. The keyboard shortcuts
    // (paragraph, heading1..3) are the editor's own keymap and do not depend on this control.
    // ED-OGL-12: where the shell has the sample's "Stil odlomka" dialog (openStyle), the control is the sample's button
    // instead: the current style's name and a small arrow, opening the dialog (workspace.js btn('style', ...)).
    run.openStyle
      ? { id: "block", label: t.blockStyle, actions: [{
        id: "block", label: blockLabel(state.block), icon: "paragraph" as const, visual: styleButtonVisual(blockLabel(state.block)),
        popup: "dialog" as const, disabled: off, onSelect: run.openStyle,
      }] }
      : { id: "block", label: t.blockStyle, actions: [], choice: {
        value: state.block, disabled: off, onChange: (value) => run.setBlock(value as BlockStyle),
        options: BLOCK_OPTIONS,
      } },
    { id: "text", label: t.text, actions: [
      { id: "bold", label: t.bold, icon: "bold", pressed: state.bold, disabled: off, shortcut: keysOf("bold"), onSelect: run.toggleBold },
      { id: "italic", label: t.italic, icon: "italic", pressed: state.italic, disabled: off, shortcut: keysOf("italic"), onSelect: run.toggleItalic },
      ...(run.toggleUnderline ? [{
        id: "underline", label: toolbarBehaviourHr.underline, icon: "paragraph" as const, pressed: !!state.underline,
        disabled: off, shortcut: keysOf("underline"), onSelect: run.toggleUnderline,
      }] : []),
      // ED-OGL-17: the sample's toolsMap order (strike, sub, sup; clean after them). No shortcut: workspace.js has none.
      ...formatActions(state, run, off),
    ] },
    { id: "blocks", label: t.blocks, actions: [
      { id: "bulletList", label: t.bulletList, icon: "bulletList", pressed: state.bulletList, disabled: off, shortcut: keysOf("bulletList"), onSelect: run.toggleBulletList },
      { id: "numberedList", label: t.numberedList, icon: "numberedList", pressed: state.numberedList, disabled: off, shortcut: keysOf("numberedList"), onSelect: run.toggleNumberedList },
      { id: "quote", label: t.quote, icon: "quote", pressed: state.quote, disabled: off, shortcut: keysOf("quote"), onSelect: run.toggleQuote },
    ] },
  ];
}

/** Precrtano, Indeks, Eksponent and Ukloni oblikovanje, each only when the shell gives its command. */
function formatActions(state: ToolbarState, run: ToolbarCommands, off: boolean) {
  const tools = [
    { id: "underlineStyle", label: textLookHr.underlineTitle, onSelect: run.openUnderlineStyle, pressed: state.underlineStyle },
    { id: "textColor", label: textLookHr.colorTitle, onSelect: run.openTextColor, pressed: state.textColor },
    { id: "textColorLast", label: textLookHr.lastColor, onSelect: run.applyLastTextColor, pressed: undefined },
    { id: "strike", label: toolbarBehaviourHr.strike, onSelect: run.toggleStrike, pressed: state.strike },
    { id: "sub", label: toolbarBehaviourHr.sub, onSelect: run.toggleSub, pressed: state.sub },
    { id: "sup", label: toolbarBehaviourHr.sup, onSelect: run.toggleSup, pressed: state.sup },
    { id: "clean", label: toolbarBehaviourHr.clean, onSelect: run.clearFormatting, pressed: undefined },
    { id: "look", label: toolbarBehaviourHr.look, onSelect: run.carryLook, pressed: state.look },
  ] as const;
  return tools.flatMap(({ id, label, onSelect, pressed }) => (onSelect ? [{
    id, label, icon: "paragraph" as const, disabled: off || (id !== "look" && !!state.formatOff?.[id]), onSelect,
    // The sample's updateTools sets aria-pressed for sub and sup; strike is a mark too, so it says when it is on.
    ...(id === "clean" || id === "textColorLast" ? {} : { pressed: !!pressed }),
  }] : []));
}

/** A heading of the document as the editor lists it. */
export type HeadingInput = { id: string; level: number; title: string };

/** Numbers the headings "1.", "1.1.", "1.1.1." by level; levels above 3 are listed as 3. */
export function outlineEntries(headings: readonly HeadingInput[]): OutlineEntry[] {
  const counters = [0, 0, 0];
  return headings.map((h) => {
    const level = (Math.min(3, Math.max(1, Math.trunc(h.level))) as 1 | 2 | 3);
    counters[level - 1] = (counters[level - 1] ?? 0) + 1;
    for (let i = level; i < 3; i++) counters[i] = 0;
    return { id: h.id, level, title: h.title, number: counters.slice(0, level).join(".") };
  });
}

/** The heading that holds the cursor: the last one at or before it. */
export function currentHeadingId(positions: readonly { id: string; pos: number }[], cursor: number): string | null {
  let current: string | null = null;
  for (const p of positions) if (p.pos <= cursor) current = p.id;
  return current;
}

/** Words for the progress: the body only, footnotes left out. */
export function progressWords(blocks: readonly ProgressBlock[]): number {
  return bodyWordCount(blocks);
}

export type { WordRange };
