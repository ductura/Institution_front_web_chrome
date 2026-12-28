// ED-127: Umetni › Poveznica, the prototype's acLink and acLinkDel (acad.js).
// The mark `link` is in schema v4 only (extensions-v4 Link, validated by
// validMark); a v3 work offers the item off, with the reason beside it.
import type { Editor } from "@tiptap/core";

import { isOpenableLink } from "../marks/hole-note";

export type LinkOutcome = "done" | "noSelection" | "invalid" | "unavailable";

/** True when the editor's schema has the link mark (a v4 work). */
export const linkAvailable = (editor: Editor | null): boolean =>
  Boolean(editor && !editor.isDestroyed && editor.schema.marks.link);

/** True when the caret or the selection is in a link. */
export const linkActive = (editor: Editor | null): boolean =>
  linkAvailable(editor) && editor!.isActive("link");

/** The address of the link the whole selection stands in, when it may be followed. */
export function openHref(editor: Editor): string | null {
  const href = String(editor.getAttributes("link")["href"] ?? "").trim();
  return isOpenableLink(href) ? href : null;
}

/** Follows an address `openHref` allowed, as the bubble's own link does: in a new tab that knows nothing of the work. */
export function followLink(href: string): void {
  const link = document.createElement("a");
  Object.assign(link, { href, target: "_blank", rel: "noopener noreferrer" });
  link.click();
}

/** The address as typed, made whole: "primjer.hr" gets https://, "netko@primjer.hr" gets mailto:. */
export function normalizeHref(typed: string): string {
  const value = typed.trim();
  if (value === "" || /^[a-z][a-z0-9+.-]*:/i.test(value)) return value;
  if (/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(value)) return `mailto:${value}`;
  return `https://${value}`;
}

/** The text a link on `range` would carry now (what the dialog's "Tekst" starts from). */
export function linkTextOf(editor: Editor, range: { from: number; to: number }): string {
  return editor.state.doc.textBetween(range.from, range.to, " ");
}

/**
 * The link on the selected text; the schema's own check refuses an address it would not keep. ED-OGL-4: with `text`
 * (the sample's "Tekst") the link carries that text: it replaces the selection, or is written at the caret when
 * nothing is selected. Without `text` the selected text stays as it is. The caret ends right after the link:
 * with the link left selected, the next letter typed would replace it.
 */
export function applyLink(editor: Editor, typed: string, range?: { from: number; to: number }, text?: string): LinkOutcome {
  if (!linkAvailable(editor)) return "unavailable";
  const from = range?.from ?? editor.state.selection.from;
  const to = range?.to ?? editor.state.selection.to;
  const current = from === to ? "" : linkTextOf(editor, { from, to });
  const wanted = text === undefined ? current : text.trim();
  if (wanted === "") return "noSelection";
  const href = normalizeHref(typed);
  if (wanted === current) return editor.chain().focus().setTextSelection({ from, to }).setLink(href).setTextSelection(to).run() ? "done" : "invalid";
  // A string is parsed as HTML. Keep the label literal so the link ends before the surrounding text.
  const write = (chain: ReturnType<Editor["chain"]>) => chain.insertContentAt({ from, to }, { type: "text", text: wanted })
    .setTextSelection({ from, to: from + wanted.length }).setLink(href);
  // Dry run first: a chain dispatches what it did even when its last step is refused, so an address the schema
  // would not keep must be found out before the text is touched.
  if (!write(editor.can().chain()).run()) return "invalid";
  return write(editor.chain().focus()).setTextSelection(from + wanted.length).run() ? "done" : "invalid";
}
export type LinkSpan = { from: number; to: number; text: string };

/** ED-OGL-12: every link of the work as one span (adjacent text nodes with the same address join), for the sample's "Ukloni poveznicu" list. */
export function listLinks(editor: Editor | null): LinkSpan[] {
  if (!linkAvailable(editor) || !editor) return [];
  const spans: Array<LinkSpan & { href: unknown }> = [];
  editor.state.doc.descendants((node, pos) => {
    if (!node.isText) return;
    const mark = node.marks.find((m) => m.type.name === "link");
    if (!mark) return;
    const last = spans[spans.length - 1];
    const href = (mark.attrs as { href?: unknown }).href;
    if (last && last.to === pos && href === last.href) { last.to = pos + node.nodeSize; last.text += node.text ?? ""; }
    else spans.push({ from: pos, to: pos + node.nodeSize, text: node.text ?? "", href });
  });
  return spans.map(({ from, to, text }) => ({ from, to, text }));
}

/** The link on one span of `listLinks` taken off; the text stays. */
export function removeLinkAt(editor: Editor, span: { from: number; to: number }): boolean {
  if (!linkAvailable(editor)) return false;
  return editor.chain().focus().setTextSelection({ from: span.from, to: span.to }).unsetLink().run();
}

/** The whole link the caret is in, or the links in the selection, taken off; the text stays. */
export function removeLink(editor: Editor): boolean {
  if (!linkActive(editor)) return false;
  return editor.chain().focus().extendMarkRange("link").unsetLink().run();
}
