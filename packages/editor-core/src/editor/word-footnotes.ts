import { footnotePlainText, MAX_FOOTNOTE_CONTENT_NODES, type TextNodeV4 } from "../document/document/schema";
import { validateFootnoteV4 } from "../document/document/validate-v4";

// Read only the text after Word's backlink. Other structures (links, line breaks,
// images, etc.) are safer left in the original paragraph than flattened into a note.
function readNote(body: Element, back: Element) {
  const content: TextNodeV4[] = [];
  let found = false;
  const walker = body.ownerDocument.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (back.contains(node)) {
      found = true;
      continue;
    }
    const text = node.textContent!.replace(/[ \t\r\n]+/gu, " ");
    if (!found) {
      if (text.trim()) return null;
      continue;
    }
    const parent = node.parentElement!;
    const marks: TextNodeV4["marks"] = [];
    if (parent.closest("b, strong")) marks.push("bold");
    if (parent.closest("i, em")) marks.push("italic");
    const last = content.at(-1);
    if (last && last.marks.join() === marks.join()) last.text += text;
    else content.push({ type: "text", text, marks });
    if (content.length > MAX_FOOTNOTE_CONTENT_NODES) return null;
  }
  while (content.length && !content[0]!.text.trim()) content.shift();
  while (content.length && !content.at(-1)!.text.trim()) content.pop();
  const first = content[0];
  const last = content.at(-1);
  if (!first || !last) return null;
  first.text = first.text.trimStart();
  last.text = last.text.trimEnd();
  return validateFootnoteV4({ type: "footnote", text: footnotePlainText(content), content }, "$", [], 4);
}

/** Match a single reciprocal local Word pair before id/name are stripped. Install
 * only freshly validated attributes afterwards, never attributes from the page. */
export function wordFootnote(root: DocumentFragment): (() => void) | null {
  const links = root.querySelectorAll('a[href^="#_ftn"]');
  if (links.length !== 2) return null;
  const [ref, back] = links;
  if (!ref || !back) return null;
  const number = /^#_ftn([1-9]\d{0,8})$/u.exec(ref.getAttribute("href")!)?.[1];
  if (!number || back.getAttribute("href") !== "#_ftnref" + number) return null;
  const unique = (key: string, anchor: Element) => {
    const matches = root.querySelectorAll(`[name="${key}"], [id="${key}"]`);
    return matches.length === 1 && matches[0] === anchor;
  };
  if (!unique("_ftnref" + number, ref) || !unique("_ftn" + number, back)) return null;
  for (const link of links) {
    const label = link.textContent.trim();
    if (label !== number && label !== "[" + number + "]") return null;
    if (link.closest("table") || link.querySelector(":not(span, sup)")) return null;
  }
  const line = ref.closest("p");
  const body = back.closest("p");
  if (!line || !body || line === body || /mso-list\s*:/iu.test(line.getAttribute("style") ?? "")) return null;
  const container = body.closest(`div[id="ftn${number}"], div[style*="mso-element:footnote"]`);
  if (container && (container.querySelectorAll("p").length !== 1 || container.textContent.trim() !== body.textContent.trim())) return null;
  const notes = root.querySelectorAll("p.MsoFootnoteText");
  if (notes.length !== 1 || notes[0] !== body) return null;
  for (const child of body.querySelectorAll("*")) {
    // Word often ends a paragraph with an empty Office namespace element.
    if (child.localName === "o:p" && !child.hasChildNodes()) continue;
    if (child !== back && !back.contains(child) && !child.matches("span, b, strong, i, em")) return null;
  }
  const note = readNote(body, back);
  if (!note) return null;
  return () => {
    if (!root.contains(ref) || !root.contains(body)) return;
    const span = root.ownerDocument.createElement("span");
    span.setAttribute("data-footnote", "");
    span.setAttribute("data-text", note.text);
    if (note.content?.some(node => node.type === "text" && node.marks.length)) {
      span.setAttribute("data-content", JSON.stringify(note.content));
    }
    ref.replaceWith(span);
    body.remove();
  };
}
