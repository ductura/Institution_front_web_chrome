/** What a pasted citation reads as when its copy carried no text; the sheet shows an unlisted source by the same words. */
export const UNLISTED_CITATION = "(izvor nije u popisu)";

/**
 * A pasted citation stays one only while its source is in the literature of this work. Any other becomes the text it
 * was copied with, so it is still read and is recorded as pasted text; no source is ever added.
 *
 * The text comes from outside and is taken as plain text. Text beside text reads as one bracket, "(Alfa, 2020; Beta,
 * 1973)", as the sheet draws two citations that touch.
 */
export function pastedCitations(html: string, listed: (sourceId: string) => boolean): string {
  // Attribute names cannot be written in another way in HTML, so a page without this name holds no citation.
  if (!/data-citation/iu.test(html)) return html;
  // Template contents are inert: nothing runs or loads while they are read.
  const template = document.createElement("template");
  template.innerHTML = html;
  let changed = false;
  /** The citation made text just before, while its text stands in brackets of its own. */
  let bracketed: Element | null = null;
  for (const span of template.content.querySelectorAll("span[data-citation]")) {
    if (listed(span.getAttribute("data-source-id") ?? "")) continue;
    const read = span.textContent.replace(/\s+/gu, " ").trim();
    const joins = /^\(.*\)$/u.test(read);
    const touches = joins && bracketed !== null && bracketed === span.previousSibling;
    if (touches) bracketed!.textContent = bracketed!.textContent.slice(0, -1);
    // The span itself stays: the editor may have written on it how the copied piece is to be opened.
    span.removeAttribute("data-citation");
    span.textContent = touches ? `; ${read.slice(1)}` : read || UNLISTED_CITATION;
    bracketed = joins ? span : null;
    changed = true;
  }
  return changed ? template.innerHTML : html;
}
