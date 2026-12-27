// ED-POB-11: the page's CSP (style-src 'self') leaves `style` of parsed clipboard HTML unapplied, so the marks of the
// editor, which read it, saw none: a Google document (a `<b style="font-weight:normal">` around everything) came in all
// bold, and bold or italic said by a span came in plain. The style is read here through a style the script writes, and
// said again with elements. No text changes, and nothing is put into the page.

import Paragraph from "@tiptap/extension-paragraph";

// `styled`: the bold was said by a style, not by a b or strong element.
type Look = { readonly bold: boolean; readonly styled: boolean; readonly italic: boolean; readonly strike: boolean; readonly raised: "sup" | "sub" | null };

const PLAIN: Look = { bold: false, styled: false, italic: false, strike: false, raised: null };
const WEIGHT_TAGS = "b, strong, i, em";
const HEADING = /^H[1-6]$/u;
const INLINE = /^(?:SPAN|FONT|A|B|STRONG|I|EM|U|S)$/u;
// What is read by its own rules further on (a table keeps only text) or holds no words of the author.
const KEPT = "table, pre, script, style, title, textarea, [data-atom]";

export function pastedLook(html: string): string {
  // The editor's own copy says its marks with elements.
  if (!/\sstyle\s*=/iu.test(html) || /data-pm-slice/u.test(html)) return html;
  const page = new DOMParser().parseFromString(html, "text/html");
  // A span of the live document that is never put into it: the one of the parsed page reads nothing.
  const probe = document.createElement("span").style;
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
      let { bold, styled, italic, strike, raised } = around;
      if (tag === "B" || tag === "STRONG") [bold, styled] = [true, false];
      if (tag === "I" || tag === "EM") italic = true;
      const style = el.getAttribute("style");
      if (style) {
        probe.cssText = style;
        const before = [bold, italic];
        if (probe.fontWeight) {
          const says = /^(?:bold|bolder|[5-9]\d\d)$/u.test(probe.fontWeight);
          styled = says && (styled || !before[0]);
          bold = says;
        }
        if (probe.fontStyle) italic = /^(?:italic|oblique)/u.test(probe.fontStyle);
        if (`${probe.textDecoration} ${probe.textDecorationLine}`.includes("line-through")) strike = changed = true;
        if (probe.verticalAlign === "super" || probe.verticalAlign === "sub") {
          raised = probe.verticalAlign === "super" ? "sup" : "sub";
          changed = true;
        }
        if (bold !== before[0] || italic !== before[1]) changed = true;
      }
      const first = texts.length;
      walk(el, { bold, styled, italic, strike, raised });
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
  if (!changed) return html;
  // The weight and slant are said again at each text, so the elements that said them before go.
  for (const el of Array.from(page.body.querySelectorAll(WEIGHT_TAGS))) {
    if (!el.closest(KEPT)) el.replaceWith(...el.childNodes);
  }
  for (const [text, look] of texts) {
    let outer: Node = text;
    for (const tag of [look.raised, look.strike ? "s" : null, look.italic ? "em" : null, look.bold ? "strong" : null]) {
      if (!tag) continue;
      const wrap = page.createElement(tag);
      (outer.parentNode as Node).replaceChild(wrap, outer);
      wrap.append(outer);
      outer = wrap;
    }
  }
  return page.documentElement.outerHTML;
}

/** The paragraph of the v1 to v3 sheets: the Tiptap one, which reads the look of a paste first (v4 and v5 do in their own). */
export const ParagraphWithLook = Paragraph.extend({ transformPastedHTML: (html: string) => pastedLook(html) });
