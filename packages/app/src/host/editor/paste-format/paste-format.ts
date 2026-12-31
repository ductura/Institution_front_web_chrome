// ED-POB-11: whether a paste lost a part of its look. The letters that carry each kind of formatting are counted in the
// HTML of the clipboard and in the work before and after the paste; a kind with more letters in the clipboard than the
// work gained was not carried over. Nothing here changes the paste, and no text or markup leaves this file.
import type { Node as PmNode } from "@tiptap/pm/model";

import { clipboardDocument } from "../table/paste-table";

type Kind = "bold" | "italic" | "underline" | "strike" | "sup" | "sub" | "link" | "highlight" | "heading" | "list" | "quote" | "code" | "table" | "align";
type Counts = Map<Kind, number>;

const letters = (text: string): number => text.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
const add = (counts: Counts, kind: Kind, count: number) => { if (count > 0) counts.set(kind, (counts.get(kind) ?? 0) + count); };

const MARKS: ReadonlySet<string> = new Set<Kind>(["bold", "italic", "underline", "strike", "sup", "sub", "link", "highlight"]);
const BLOCKS: Readonly<Record<string, Kind>> = { heading: "heading", bulletItem: "list", orderedItem: "list", quote: "quote", codeBlock: "code" };

// Justified text is not one of them: the sheet justifies its paragraphs by itself (prototype-look.css).
const ALIGNED: ReadonlySet<string> = new Set(["center", "right"]);

/** The formatted letters of the work between two places. */
export function keptFormat(doc: PmNode, from = 0, to = doc.content.size): Counts {
  const counts: Counts = new Map();
  if (from >= to) return counts;
  doc.nodesBetween(from, to, (node, pos, holder) => {
    if (node.type.name === "table") {
      const rows: unknown = node.attrs.rows;
      if (Array.isArray(rows)) add(counts, "table", letters(rows.flat().join(" ")));
      return;
    }
    if (!node.isText) return;
    const count = letters(node.text!.slice(Math.max(0, from - pos), to - pos));
    for (const mark of node.marks) if (MARKS.has(mark.type.name)) add(counts, mark.type.name as Kind, count);
    const block = holder && BLOCKS[holder.type.name];
    if (block) add(counts, block, count);
    if (ALIGNED.has(holder?.attrs.align as string)) add(counts, "align", count);
  });
  return counts;
}

/** What the page says about the letters inside an element. The last four count only where they differ within the paste. */
type Look = { readonly kinds: ReadonlySet<Kind>; readonly color: string; readonly size: string; readonly font: string; readonly ground: string };

const TAGS: Readonly<Record<string, Kind>> = {
  B: "bold", STRONG: "bold", I: "italic", EM: "italic", U: "underline", S: "strike", STRIKE: "strike", DEL: "strike", SUP: "sup", SUB: "sub",
  H1: "heading", H2: "heading", H3: "heading", H4: "heading", H5: "heading", H6: "heading",
  LI: "list", BLOCKQUOTE: "quote", PRE: "code", CODE: "code", TABLE: "table",
};
const LISTS: ReadonlySet<string> = new Set(["bullet-item", "ordered-item"]);
// Office and script leftovers, and the parts of a work that are one piece in it and not letters.
const SILENT = "style, script, title, xml, template, [data-atom], [data-inline-formula], [data-citation], [data-footnote], [data-cross-reference], [data-ductura-field]";
const INLINE: ReadonlySet<string> = new Set(["SPAN", "FONT", "B", "STRONG", "I", "EM", "U", "S", "SMALL", "BIG", "A"]);

const PLAIN = /^(?:initial|unset|normal|auto|currentcolor|windowtext|transparent|none|black|white|#0{3}(?:0{3})?|#f{3}(?:f{3})?|rgba?\(0, 0, 0(?:, [\d.]+)?\)|rgb\(255, 255, 255\))$/iu;
/** The value an element sets, "" for the look of plain text, or the one it stands in. */
const own = (value: string, around: string): string => (value === "" || value === "inherit" ? around : PLAIN.test(value) ? "" : value.toLowerCase());
const px = (value: string): string => {
  const points = /^([\d.]+)pt$/iu.exec(value);
  return points ? `${Math.round((Number(points[1]) * 40) / 3) / 10}px` : value;
};

function lookOf(el: HTMLElement, style: CSSStyleDeclaration, around: Look): Look {
  const kinds = new Set(around.kinds);
  const tag = el.tagName;
  const heading = TAGS[tag] === "heading";
  const inTable = kinds.has("table");
  // A heading and a head cell are bold by themselves; that is the look of the block, not of its words.
  const weight = heading || tag === "TH" ? "" : style.fontWeight;
  if (tag === "A") {
    if (/^(?:https?|mailto):/iu.test(el.getAttribute("href") ?? "")) kinds.add("link");
  } else if (TAGS[tag]) kinds.add(TAGS[tag]);
  if (weight !== "") kinds[/^(?:bold|bolder|[6-9]\d\d)$/u.test(weight) ? "add" : "delete"]("bold");
  if (style.fontStyle !== "") kinds[/^(?:italic|oblique)/u.test(style.fontStyle) ? "add" : "delete"]("italic");
  const line = `${style.textDecoration} ${style.textDecorationLine}`;
  if (line.includes("underline")) kinds.add("underline");
  if (line.includes("line-through")) kinds.add("strike");
  if (style.verticalAlign === "super") kinds.add("sup");
  if (style.verticalAlign === "sub") kinds.add("sub");
  if (tag === "MARK" || /mso-highlight\s*:/iu.test(el.getAttribute("style") ?? "")) kinds.add("highlight");
  const block = el.getAttribute("data-block") ?? "";
  if (LISTS.has(block) || /mso-list\s*:\s*l\d/iu.test(el.getAttribute("style") ?? "")) kinds.add("list");
  if (block === "quote") kinds.add("quote");
  // A link is blue and underlined by itself, and the cells of a table are aligned by the table.
  if (kinds.has("link")) kinds.delete("underline");
  const align = (el.getAttribute("data-align") ?? (style.textAlign || el.getAttribute("align")) ?? "").toLowerCase();
  if (align !== "" && !inTable && !INLINE.has(tag)) kinds[ALIGNED.has(align) ? "add" : "delete"]("align");
  if (kinds.has("table")) kinds.delete("align");
  return {
    kinds,
    color: own(style.color || (el.getAttribute("color") ?? ""), around.color),
    size: own(px(style.fontSize) || (tag === "SMALL" || tag === "BIG" ? tag : tag === "FONT" ? el.getAttribute("size") ?? "" : ""), around.size),
    font: own((style.fontFamily || (el.getAttribute("face") ?? "")).split(",")[0]!.replace(/["']/gu, "").trim(), around.font),
    ground: INLINE.has(tag) ? own(style.backgroundColor, around.ground) : around.ground,
  };
}

/** The formatted letters of the clipboard, and whether its colours, sizes or typefaces differ from place to place. */
export function pastedFormat(html: string): { readonly counts: Counts; readonly mixed: boolean } {
  const counts: Counts = new Map();
  const body = clipboardDocument(html)?.body;
  // The page's CSP (style-src 'self') leaves `style` of a parsed element empty; a style written by the script is read as
  // it is. The probe is never put into the page.
  const probe = document.createElement("span").style;
  const seen = { color: new Set<string>(), size: new Set<string>(), font: new Set<string>() };
  const grounds = new Map<string, number>();
  const walk = (within: Node, look: Look) => {
    for (const node of within.childNodes) {
      if (node instanceof Text || node.nodeType === 3) {
        const count = letters(node.textContent ?? "");
        if (count === 0) continue;
        const { kinds } = look;
        for (const kind of kinds) add(counts, kind, count);
        // A heading, a link and code have a look of their own in the work too.
        if (kinds.has("heading") || kinds.has("link") || kinds.has("code")) continue;
        seen.color.add(look.color);
        seen.font.add(look.font);
        if (!kinds.has("sup") && !kinds.has("sub")) seen.size.add(look.size);
        if (!kinds.has("highlight")) grounds.set(look.ground, (grounds.get(look.ground) ?? 0) + count);
      } else if (node.nodeType === 1) {
        const el = node as HTMLElement;
        const style = el.getAttribute("style") ?? "";
        if (el.matches(SILENT) || /mso-list\s*:\s*ignore|display\s*:\s*none/iu.test(style) || !el.style) continue;
        if (probe.cssText !== "" || style !== "") probe.cssText = style;
        walk(el, lookOf(el, probe, look));
      }
    }
  };
  if (body) walk(body, { kinds: new Set(), color: "", size: "", font: "", ground: "" });
  // One ground under the whole passage is the page's own.
  if (grounds.size > 1) for (const [ground, count] of grounds) if (ground !== "") add(counts, "highlight", count);
  return { counts, mixed: Object.values(seen).some((values) => values.size > 1) };
}

/**
 * Whether the paste left a part of the look of `html` out. `gained`: the formatted letters the work got by it. A look
 * the whole passage shares (its colour, size or typeface) is the page's own, and the work has its own for that.
 */
export function losesFormat(html: string, gained: (kind: Kind) => number): boolean {
  const { counts, mixed } = pastedFormat(html);
  return mixed || [...counts].some(([kind, count]) => count > gained(kind));
}
