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

function readPair(ref: Element, back: Element, number: string) {
  if (!(ref.compareDocumentPosition(back) & ref.DOCUMENT_POSITION_FOLLOWING)) return null;
  const line = ref.closest("p");
  const body = back.closest("p");
  if (!line || !body || line.matches(".MsoFootnoteText") || !body.matches(".MsoFootnoteText") || /mso-list\s*:/iu.test(line.getAttribute("style") ?? "")) return null;
  const container = body.closest('div[id^="ftn"], div[style*="mso-element:footnote"]');
  if (container?.id.startsWith("ftn") && container.id !== "ftn" + number) return null;
  if (container && (container.querySelectorAll("p").length !== 1 || container.textContent.trim() !== body.textContent.trim())) return null;
  for (const child of body.querySelectorAll("*")) {
    // Word often ends a paragraph with an empty Office namespace element.
    if (child.localName === "o:p" && !child.hasChildNodes()) continue;
    if (child !== back && !back.contains(child) && !child.matches("span, b, strong, i, em")) return null;
  }
  const note = readNote(body, back);
  return note && { ref, back, body, note };
}

/** Resolve every local target before stripping attributes. Never remove any of
 * the note paragraphs when a label is ambiguous or one of the pairs is incomplete. */
export function wordFootnotes(root: DocumentFragment): (() => void) | null {
  const links = root.querySelectorAll('a[href^="#_ftn"]');
  if (!links.length || links.length !== 2 * root.querySelectorAll("p.MsoFootnoteText").length) return null;
  const targets = new Map<string, Element>();
  for (const el of root.querySelectorAll('[name^="_ftn"], [id^="_ftn"]')) {
    for (const key of [el.getAttribute("name"), el.id]) {
      if (!key?.startsWith("_ftn")) continue;
      if (targets.has(key) && targets.get(key) !== el) return null;
      targets.set(key, el);
    }
  }
  if (targets.size !== links.length) return null;
  const pairs: NonNullable<ReturnType<typeof readPair>>[] = [];
  for (const link of links) {
    const match = /^#_ftn(ref)?([1-9]\d{0,8})$/u.exec(link.getAttribute("href")!);
    if (!match) return null;
    const number = match[2]!;
    const label = link.textContent.trim();
    if (label !== number && label !== "[" + number + "]") return null;
    if (link.closest("table") || link.querySelector(":not(span, sup)")) return null;
    if (match[1]) continue;
    const back = targets.get("_ftn" + number);
    if (targets.get("_ftnref" + number) !== link || !back?.matches("a") || back.getAttribute("href") !== "#_ftnref" + number) return null;
    const pair = readPair(link, back, number);
    if (!pair) return null;
    pairs.push(pair);
  }
  if (pairs.length * 2 !== links.length) return null;
  return () => {
    if (pairs.some(({ ref, body, back }) => !root.contains(ref) || !root.contains(body) || !body.contains(back))) return;
    for (const { ref, body, note } of pairs) {
      const span = root.ownerDocument.createElement("span");
      span.setAttribute("data-footnote", "");
      span.setAttribute("data-text", note.text);
      if (note.content?.some(node => node.type === "text" && node.marks.length)) {
        span.setAttribute("data-content", JSON.stringify(note.content));
      }
      ref.replaceWith(span);
      body.remove();
    }
  };
}
