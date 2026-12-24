// model.js extract() of the prototype: the work and the final review as a page the teacher keeps. The work comes as our
// engine draws it, so its tables and emphasis stay; everything else goes through esc(). The receipt is the server's own PDF.
import { downloadBlob } from "@/components/editor/EarlierDraft";
import { esc, timeOf, type ReaderData } from "../reader-model";

const STYLE = "body{max-width:720px;margin:6vw auto;padding:0 6vw;color:#2a2825;font:18px/1.57 Georgia,serif;overflow-wrap:anywhere}h1{font-size:2em;line-height:1.1}h2{font-size:1.4em;margin:1.6em 0 .4em;break-after:avoid}small{font:14px/1.5 system-ui;color:#625339}hr{border:0;border-bottom:1px solid #d5c6a9;margin:2em auto}blockquote{margin:1em 2em;color:#624a32;font-style:italic}table{border-collapse:collapse}td,th{border:1px solid #d5c6a9;padding:.3em .6em;text-align:left}p{orphans:3;widows:3}";
const KEPT = new Set(["colspan", "rowspan"]);

/** The drawing without what belongs to the screen: no attributes, no pictures the file could not carry. */
function plainMarkup(section: Element): string {
  const copy = section.cloneNode(true) as Element;
  copy.querySelectorAll("svg, button, style, script").forEach((part) => part.remove());
  copy.querySelectorAll("img").forEach((picture) => picture.replaceWith(picture.alt ? `[Slika: ${picture.alt}]` : "[Slika]"));
  copy.querySelectorAll<HTMLElement>("[data-marker]").forEach((item) => item.prepend(item.dataset.marker + " "));
  copy.querySelectorAll<HTMLElement>("[data-quote]").forEach((quote) => {
    const block = document.createElement("blockquote");
    block.append(...quote.childNodes); quote.replaceWith(block);
  });
  for (const part of copy.querySelectorAll("*")) for (const name of part.getAttributeNames()) if (!KEPT.has(name)) part.removeAttribute(name);
  return `<section>${copy.innerHTML}</section>`;
}

/** `inner` is markup. */
function page(kind: string, data: ReaderData, inner: string): string {
  const at = timeOf(data.versions.find((v) => v.revision === data.revision)?.at ?? "");
  return `<!doctype html><html lang="hr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${kind}, Ductura</title><style>${STYLE}</style></head><body><small>Ductura, ${kind.toLocaleLowerCase("hr")}</small><h1>${esc(data.title)}</h1><p>${esc(data.student)}${data.institution ? ", " + esc(data.institution) : ""}<br>${esc(data.workType)}, V${data.revision}</p><hr>${inner}<hr><small>Predano ${esc(at)}</small></body></html>`;
}

export const workPage = (data: ReaderData, whole: Element): string => page("Predani rad", data, [...whole.querySelectorAll("section")].map(plainMarkup).join(""));

export type ReviewItem = { readonly chapter: string; readonly quote: string; readonly text: string };
const lines = (text: string) => esc(text).replace(/\n/g, "<br>");
export const reviewPage = (data: ReaderData, letter: string, items: readonly ReviewItem[]): string => page("Završni osvrt", data,
  `<p>${lines(letter)}</p>` + items.map((item) => `<section><h2>${esc(item.chapter)}</h2><blockquote>${lines(item.quote)}</blockquote><p>${lines(item.text)}</p></section>`).join(""));

export function savePage(html: string, name: "Rad" | "Osvrt", revision: number) {
  downloadBlob(new Blob([html], { type: "text/html;charset=utf-8" }), `Ductura_${name}_V${revision}.html`);
}
