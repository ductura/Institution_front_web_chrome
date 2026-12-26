import { MAX_LIST_LEVEL, MAX_PARAGRAPH_INDENT } from "../document/document/schema";

// Word puts numbering in a generated span and the actual depth on the paragraph.
// Keep an unrecognised marker as text instead of guessing at the author's words.
function listItem(p: HTMLElement): boolean {
  const match = /(?:^|;)\s*mso-list:\s*l\d+\s+level(\d+)\b/iu.exec(p.getAttribute("style") ?? "");
  if (!match) return false;
  const marker = Array.from(p.querySelectorAll("span[style]")).find((span) =>
    /(?:^|;)\s*mso-list:\s*ignore\s*(?:;|$)/iu.test(span.getAttribute("style") ?? ""));
  if (!marker) return false;
  const label = marker.textContent.trim();
  const bullet = /^[•·●○◦▪■–—\-\uf0b7\uf0a7o]$/u.test(label);
  // Word's alphabetic pattern can repeat the letter after z (aa, bb, ...).
  // Only accept repeated letters, not arbitrary words in an ignored marker.
  if (!bullet && !/^(?:\d+(?:\.\d+)*|([a-z])\1*|[ivxlcdm]+)[.)]$/iu.test(label)) return false;
  marker.remove();
  p.setAttribute("data-block", bullet ? "bullet-item" : "ordered-item");
  p.setAttribute("data-level", String(Math.min(Math.max(0, Number(match[1]) - 1), MAX_LIST_LEVEL)));
  return true;
}

function paragraph(p: HTMLElement) {
  const heading = /(?:^|\s)MsoHeading([123])(?:\s|$)/iu.exec(p.className);
  if (heading) {
    const node = p.ownerDocument.createElement("h" + heading[1]);
    while (p.firstChild) node.appendChild(p.firstChild);
    p.replaceWith(node);
    return;
  }
  if (listItem(p)) return;
  if (/(?:^|\s)Mso(?:Intense)?Quote(?:\s|$)/iu.test(p.className)) p.setAttribute("data-block", "quote");
  const alignment = p.style.textAlign || p.getAttribute("align")?.toLowerCase();
  if (alignment && ["center", "justify", "right"].includes(alignment)) p.setAttribute("data-align", alignment);
  // Only an exact multiple of a standard quarter-inch left indent. A first-line
  // or hanging indent is a different setting and must not shift a whole block.
  const margin = /^([\d.]+)(in|pt|cm|px)$/u.exec(p.style.marginLeft);
  if (margin && !p.style.textIndent) {
    const unit = { in: 0.25, pt: 18, cm: 0.635, px: 24 }[margin[2]!];
    if (!unit) return;
    const value = Number(margin[1]) / unit;
    if (Number.isInteger(value) && value >= 1 && value <= MAX_PARAGRAPH_INDENT) p.setAttribute("data-indent", String(value));
  }
}

/** The bytes of a picture written into the page itself. They are never read here and must not count as its length. */
const PICTURE_BYTES = /(\ssrc\s*=\s*)(["'])data:image\/[^]*?\2/giu;

const fromWord = (html: string) =>
  html.length <= 2_000_000 && /(?:\bclass\s*=\s*["']?(?:Mso|WordSection)|mso-list\s*:|urn:schemas-microsoft-com:office:word)/iu.test(html);

/** Takes out of a parsed Word page what never comes into the work; false for a page that is not read as Word's. */
function strip(root: ParentNode): boolean {
  if (root.querySelector("[data-pm-slice], pre") || !Array.from(root.querySelectorAll("p, h1, h2, h3")).some((el) => !el.closest("table"))) return false;
  root.querySelectorAll("style, script, meta, link, xml, iframe, object, embed").forEach((el) => el.remove());
  return true;
}

const pictures = (root: ParentNode) => Array.from(root.querySelectorAll("img, svg, v\\:imagedata"));
const pictureLabel = (image: Element) =>
  (image.getAttribute("alt") || image.getAttribute("aria-label") || image.querySelector("title")?.textContent || "").replace(/\s+/gu, " ").trim();

/** What stands in the text in place of a picture from Word, until the student adds it. */
export const missingPicture = (label: string): string => (label ? `[Slika nije umetnuta – ${label}]` : "[Slika nije umetnuta]");

/** A picture of a pasted Word page: its description, where the page says its bytes are, and whether it stands in a table. */
export type WordPicture = { readonly label: string; readonly src: string; readonly inTable: boolean };

/** The pictures of a pasted Word page in their order, which is the order of the marks `wordPaste` leaves. `alone`: the page holds nothing else. */
export function wordPictures(html: string): { readonly pictures: readonly WordPicture[]; readonly alone: boolean } {
  const sources: string[] = [];
  // The bytes stay out of the parsed page as they do in `wordPaste`, so both read the same page.
  const light = html.replace(PICTURE_BYTES, (all, name: string) => `${name}"kept-picture-${sources.push(all.slice(name.length + 1, -1)) - 1}"`);
  if (!fromWord(light)) return { pictures: [], alone: false };
  // Only read, never put into the page: a parsed document runs no script and loads no picture.
  const root = new DOMParser().parseFromString(light, "text/html").documentElement;
  if (!strip(root)) return { pictures: [], alone: false };
  const found = pictures(root).map((image) => {
    const src = image.getAttribute("src") ?? "";
    const kept = /^kept-picture-(\d+)$/u.exec(src);
    return { label: pictureLabel(image), src: kept ? sources[Number(kept[1])] ?? "" : src, inTable: image.closest("table") !== null };
  });
  pictures(root).forEach((image) => image.remove());
  root.querySelectorAll("title").forEach((el) => el.remove());
  return { pictures: found, alone: found.length === 1 && !(root.textContent ?? "").trim() };
}

/** Normalise Word's clipboard dialect before the normal schema, id and source
 * checks. Never dispatch a second edit or interpret Office objects as work ids. */
export function wordPaste(html: string, emptyParagraph: boolean): string {
  const light = html.replace(PICTURE_BYTES, '$1""');
  if (!fromWord(light)) return html;
  // Template contents are inert. Only the resulting string goes to ProseMirror.
  const template = document.createElement("template");
  template.innerHTML = light;
  const root = template.content;
  if (!strip(root)) return html;
  // A table is read cell by cell afterwards (paste-tables.ts), so what stands in it keeps its markup here.
  const outside = <T extends Element>(selector: string) => Array.from(root.querySelectorAll<T & HTMLElement>(selector)).filter((el) => !el.closest("table"));
  // Raw Word images have no verified attachment. Leave an explicit text
  // marker at the original position, in the same paste and undo step.
  for (const image of pictures(root)) image.replaceWith(missingPicture(pictureLabel(image)));
  root.querySelectorAll("title").forEach((el) => el.remove());
  for (const el of root.querySelectorAll<HTMLElement>("table [data-atom]")) el.removeAttribute("data-atom");
  for (const el of outside("*")) {
    for (const attribute of Array.from(el.attributes)) {
      if (!["style", "class", "align", "href", "lang"].includes(attribute.name)) el.removeAttribute(attribute.name);
    }
    if (el.tagName === "P") paragraph(el);
    if (el.tagName === "SPAN") {
      const vertical = el.style.verticalAlign;
      if (vertical === "super" || vertical === "sub") {
        const tag = el.ownerDocument.createElement(vertical === "super" ? "sup" : "sub");
        el.replaceWith(tag);
        tag.append(el);
      }
    }
  }
  // With an empty destination keep the first block's style. In the middle of
  // a sentence retain the ordinary open slice, so surrounding text stays put.
  const first = outside("p, h1, h2, h3")[0];
  if (emptyParagraph && first && !root.querySelector("ul, ol, blockquote")) {
    first.setAttribute("data-pm-slice", "0 0 []");
  }
  return template.innerHTML;
}
