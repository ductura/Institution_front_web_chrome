// ED-POB-11: the page's CSP (style-src 'self') leaves `style` of parsed clipboard HTML unapplied, so the marks of the
// editor, which read it, saw none: a Google document (a `<b style="font-weight:normal">` around everything) came in all
// bold, and bold or italic said by a span came in plain. The style is read here through a style the script writes, and
// said again with elements. No text changes, and nothing is put into the page.
// A Google document says more by style alone, so for it only the underline, the alignment of a paragraph and the spaces
// that follow one another are said again too: an ordinary paste and one from Word read as before.

import Paragraph from "@tiptap/extension-paragraph";
import { Fragment, Slice } from "@tiptap/pm/model";
import { Plugin } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

// `styled`: the bold was said by a style, not by a b or strong element.
type Look = { readonly bold: boolean; readonly styled: boolean; readonly italic: boolean; readonly strike: boolean; readonly underline: boolean; readonly linked: boolean; readonly spaces: boolean; readonly raised: "sup" | "sub" | null };

const PLAIN: Look = { bold: false, styled: false, italic: false, strike: false, underline: false, linked: false, spaces: false, raised: null };
export const GOOGLE = /\sid\s*=\s*["']?docs-internal-guid-/iu;
const ALIGNED = /^(?:center|right|justify)$/u;
// Stands for a space that the parser would drop or join, until the slice is made. A noncharacter: no document holds it.
const SPACE = "\uFDD0";
const BLOCKS = "p, h1, h2, h3, h4, h5, h6, li, div";
const WEIGHT_TAGS = "b, strong, i, em";
const HEADING = /^H[1-6]$/u;
const INLINE = /^(?:SPAN|FONT|A|B|STRONG|I|EM|U|S)$/u;
// What is read by its own rules further on (a table keeps only text) or holds no words of the author.
const KEPT = "table, pre, script, style, title, textarea, [data-atom]";

export function pastedLook(html: string): string {
  // The editor's own copy says its marks with elements.
  if (!/\sstyle\s*=/iu.test(html) || /data-pm-slice/u.test(html)) return html;
  const google = GOOGLE.test(html);
  const page = new DOMParser().parseFromString(html, "text/html");
  // A span of the live document that is never put into it: the one of the parsed page reads nothing.
  const probe = document.createElement("span").style;
  // A document repeats a few styles thousands of times over: each is read once.
  const styles = new Map<string, ReturnType<typeof said>>();
  const said = (style: string) => {
    probe.cssText = style;
    const { fontWeight, fontStyle, textDecoration, textDecorationLine, verticalAlign, whiteSpace, textAlign } = probe;
    return { fontWeight, fontStyle, textDecoration, textDecorationLine, verticalAlign, whiteSpace, textAlign };
  };
  const texts: [Text, Look][] = [];
  let changed = false;
  const walk = (within: Element, around: Look) => {
    for (const node of within.childNodes) {
      if (node.nodeType === 3) {
        if (node.textContent!.trim() !== "" || INLINE.test(within.tagName)) texts.push([node as Text, around]);
        continue;
      }
      if (node.nodeType !== 1 || (node as Element).matches(KEPT)) continue;
      const el = node as Element;
      const tag = el.tagName;
      let { bold, styled, italic, strike, underline, linked, spaces, raised } = around;
      // A link is underlined by itself.
      if (tag === "A") linked = true;
      if (tag === "B" || tag === "STRONG") [bold, styled] = [true, false];
      if (tag === "I" || tag === "EM") italic = true;
      const style = el.getAttribute("style");
      if (style) {
        let read = styles.get(style);
        if (!read) styles.set(style, (read = said(style)));
        const before = [bold, italic];
        if (read.fontWeight) {
          const says = /^(?:bold|bolder|[5-9]\d\d)$/u.test(read.fontWeight);
          styled = says && (styled || !before[0]);
          bold = says;
        }
        if (read.fontStyle) italic = /^(?:italic|oblique)/u.test(read.fontStyle);
        const decoration = `${read.textDecoration} ${read.textDecorationLine}`;
        if (decoration.includes("line-through")) strike = changed = true;
        if (google) {
          if (decoration.includes("underline")) underline = true;
          if (read.whiteSpace) spaces = /^(?:pre|pre-wrap|break-spaces)$/u.test(read.whiteSpace);
          if (tag === "P" && ALIGNED.test(read.textAlign)) {
            el.setAttribute("data-align", read.textAlign);
            changed = true;
          }
        }
        if (read.verticalAlign === "super" || read.verticalAlign === "sub") {
          raised = read.verticalAlign === "super" ? "sup" : "sub";
          changed = true;
        }
        if (bold !== before[0] || italic !== before[1]) changed = true;
      }
      const first = texts.length;
      walk(el, { bold, styled, italic, strike, underline, linked, spaces, raised });
      if (HEADING.test(tag)) unbold(first, !around.bold && bold);
    }
  };
  // A bold heading is the look of the block, not of its words: the style that makes all of it bold marks nothing.
  const unbold = (first: number, itself: boolean) => {
    const within = texts.slice(first);
    if (!itself && !within.every(([text, look]) => look.bold || text.textContent!.trim() === "")) return;
    for (const entry of within) if (entry[1].styled) entry[1] = { ...entry[1], bold: false };
  };
  walk(page.body, PLAIN);
  if (keepSpaces(texts)) changed = true;
  if (texts.some(([, look]) => look.underline && !look.linked)) changed = true;
  if (!changed) return html;
  // The weight and slant are said again at each text, so the elements that said them before go.
  for (const el of Array.from(page.body.querySelectorAll(WEIGHT_TAGS))) {
    if (!el.closest(KEPT)) el.replaceWith(...el.childNodes);
  }
  for (const [text, look] of texts) {
    let outer: Node = text;
    const under = look.underline && !look.linked ? "u" : null;
    for (const tag of [look.raised, under, look.strike ? "s" : null, look.italic ? "em" : null, look.bold ? "strong" : null]) {
      if (!tag) continue;
      const wrap = page.createElement(tag);
      // The underline mark reads only this one, and only while the host says the work may have it.
      if (tag === "u") wrap.setAttribute("data-carried", "");
      (outer.parentNode as Node).replaceChild(wrap, outer);
      wrap.append(outer);
      outer = wrap;
    }
  }
  return page.documentElement.outerHTML;
}

// Under `white-space: pre-wrap` every space is a character. The parser does not see that style, and joins a run into
// one: the spaces of a run, and one that opens a paragraph, are held apart until the slice is made.
function keepSpaces(texts: readonly [Text, Look][]): boolean {
  let kept = false;
  let block: Element | null = null;
  let spaced = true;
  for (let i = 0; i < texts.length; i += 1) {
    const [text, look] = texts[i]!;
    const within = text.parentElement!.closest(BLOCKS);
    if (within !== block) [block, spaced] = [within, true];
    const value = text.data;
    if (look.spaces && value.includes(" ")) {
      const opens: boolean = spaced;
      // A space at the end of this text runs into one that starts the next, and one that closes a paragraph is dropped.
      const next = texts[i + 1]?.[0];
      const ends = !next || next.parentElement!.closest(BLOCKS) !== within || next.data.startsWith(" ");
      const held: string = value.replace(/ +/gu, (run, at: number) =>
        run.length > 1 || (at === 0 && opens) || (at + run.length === value.length && ends) ? SPACE.repeat(run.length) : run);
      if (held !== value) {
        text.textContent = held;
        kept = true;
      }
    }
    if (value !== "") spaced = value.endsWith(" ");
  }
  return kept;
}

const withSpaces = (fragment: Fragment): Fragment => {
  const nodes = fragment.content.map((node) => {
    if (node.isText) return node.text!.includes(SPACE) ? node.type.schema.text(node.text!.replaceAll(SPACE, " "), node.marks) : node;
    return node.copy(withSpaces(node.content));
  });
  return Fragment.from(nodes);
};

// An aligned paragraph pasted onto an empty one would join it and take its alignment; closed, it takes its place. The
// same place as for a Word page: at the top, at the start or after a block with text.
function opensAligned(slice: Slice, view: EditorView): boolean {
  const { empty, $from } = view.state.selection;
  const first = slice.content.firstChild;
  return slice.openStart === 1 && first?.type.name === "paragraph" && !!first.attrs.align && empty && $from.depth === 1
    && $from.parent.type.name === "paragraph" && !$from.parent.content.size
    && ($from.pos === 1 || view.state.doc.resolve($from.before()).nodeBefore?.isTextblock === true);
}

// A block of the slice that joins one of the document takes its alignment: the recorded step has to say the block it
// continues as it is, or the replay refuses it and the sending of the work stops (open_start_block, open_end_block).
function joining(slice: Slice, view: EditorView): Fragment {
  const { $from, $to } = view.state.selection;
  const nodes = [...slice.content.content];
  const take = (index: number, from: typeof $from.parent) => {
    const node = nodes[index]!;
    if (node.type.name !== "paragraph" || from.type !== node.type || node.attrs.align === from.attrs.align) return;
    nodes[index] = node.type.create({ ...node.attrs, align: from.attrs.align }, node.content, node.marks);
  };
  if (slice.openStart === 1 && $from.parentOffset > 0) take(0, $from.parent);
  // Text left after the paste joins the last block, and so does a second block the selection ends in.
  if (slice.openEnd === 1 && ($to.parentOffset < $to.parent.content.size || !$from.sameParent($to))) take(nodes.length - 1, $to.parent);
  return Fragment.from(nodes);
}

/** Puts back the spaces that {@link pastedLook} held apart, and keeps an aligned paste recordable. */
export function pastedSpaces(fromGoogle: () => boolean = () => false): Plugin {
  return new Plugin({ props: { transformPasted: (slice, view) => {
    if (fromGoogle() && opensAligned(slice, view)) return new Slice(withSpaces(slice.content), 0, slice.openEnd);
    return new Slice(withSpaces(joining(slice, view)), slice.openStart, slice.openEnd);
  } } });
}

/** The paragraph of the v1 to v3 sheets: the Tiptap one, which reads the look of a paste first (v4 and v5 do in their own). */
export const ParagraphWithLook = Paragraph.extend({
  transformPastedHTML: (html: string) => pastedLook(html),
  addProseMirrorPlugins: () => [pastedSpaces()],
});
