// ED-POB-92: which pictures a paste from Word left out, where their marks stand in the text, and the change that puts
// a picture in the place of its mark. Nothing here reads the network or the screen.
import { closeHistory } from "@tiptap/pm/history";
import type { Mark, Node as PmNode } from "@tiptap/pm/model";
import { Selection, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";

import { asAppChange } from "@/components/editor/origin/origin-tracker";
import { ACCEPTED_TYPES, type Ready, type Uploaded } from "@/components/editor/rich/table-image/attachment";

import { isAllowedTrimmedText } from "../../../../../editor-core/src/document/document/forbidden";
import { MAX_IMAGE_ALT_CODE_POINTS } from "../../../../../editor-core/src/document/document/schema";
import { validBlockAtom } from "../../../../../editor-core/src/editor/extensions-v4";
import { blockAtomToAttrs } from "../../../../../editor-core/src/editor/interop-v4";
import { missingPicture, type WordPictures } from "../../../../../editor-core/src/editor/word-paste";
import { rtfPictures } from "./rtf-pictures";

/** A picture a paste left out: the name to look for it by, and its bytes when the browser handed them over. */
export type LeftOut = { readonly label: string; readonly inTable: boolean; readonly file: File | null };
/**
 * The same picture once the paste is in the text: `[from, to)` is its mark. `caption` is the whole text of Word's caption,
 * the paragraph right under the mark, when that text can be the picture's title.
 */
export type Missing = {
  readonly id: number; readonly mark: string; readonly name: string; readonly from: number; readonly to: number;
  readonly file: File | null; readonly caption: string | null;
  readonly retry?: { title?: string; alt?: string; ready?: Ready; uploaded?: Uploaded };
};

type Clipboard = { getData: (type: string) => string; readonly files?: ArrayLike<File> };
const accepted = (type: string) => (ACCEPTED_TYPES as readonly string[]).includes(type);

function dataFile(src: string): File | null {
  const head = /^data:(image\/[a-z]+);base64,/iu.exec(src);
  const type = head?.[1]!.toLowerCase();
  if (!head || !type || !accepted(type)) return null;
  try {
    const raw = atob(src.slice(head[0].length));
    return new File([Uint8Array.from(raw, (c) => c.charCodeAt(0))], "slika", { type });
  } catch {
    return null;
  }
}

/** The pictures the editor took out of a page from Word, in the order of their marks, with what the clipboard holds of them. */
export function leftOut({ pictures, alone }: WordPictures, clipboard: Clipboard): LeftOut[] {
  const files = pictures.map(({ src }) => dataFile(src));
  if (files.includes(null)) {
    // The RTF is asked only here: it can be very long. Unless both name the same number of pictures, which is which is a guess.
    const rtf = rtfPictures(clipboard.getData("text/rtf"));
    if (rtf.length === pictures.length) rtf.forEach((p, i) => { files[i] ??= p && new File([p.bytes], "slika", { type: p.type }); });
    // A file beside a longer passage can be a picture of the whole passage.
    const only = alone && clipboard.files?.length === 1 ? clipboard.files[0]! : null;
    if (only && accepted(only.type)) files[0] ??= only;
  }
  return pictures.map(({ label, inTable }, i) => ({ label, inTable, file: files[i] ?? null }));
}

/** A clipboard that holds one picture and no text: a screenshot or a copied picture. */
export const isPictureOnly = (data: DataTransfer | null): boolean =>
  !!data && data.files.length === 1 && data.files[0]!.type.startsWith("image/")
  && !data.getData("text/html") && !data.getData("text/plain") && !data.getData("text/rtf");

/** Where the one picture that `after` has more than `before` stands. */
export function newPicture(before: PmNode, after: PmNode): number | null {
  const had = new Set<PmNode>();
  before.descendants((node) => { if (node.type.name === "image") had.add(node); });
  const found: number[] = [];
  after.descendants((node, pos) => { if (node.type.name === "image" && !had.has(node)) found.push(pos); });
  return found.length === 1 ? found[0]! : null;
}

/** The text of a block with one character per position. */
function textOf(block: PmNode): string {
  let text = "";
  block.forEach((child) => { text += child.isText ? child.text! : "\ufffc".repeat(child.nodeSize); });
  return text;
}

const NAME_LENGTH = 60;
const CAPTION = /^(?:slika|grafikon|graf|shema|karta|fotografija|figure)\s*\d/iu;
/** As much of the text as names a picture, without what is not text (a formula, a citation). */
function short(text: string): string {
  const plain = text.replace(/\ufffc+/gu, " ").replace(/\s+/gu, " ").trim();
  return plain.length > NAME_LENGTH ? `${plain.slice(0, NAME_LENGTH - 1).trimEnd()}…` : plain;
}

/** Longer than this is a passage that begins like a caption. */
const TITLE_LENGTH = 250;
/** "Slika 3. Kretanje cijena". The number needs its mark behind it and a title does not begin with a small letter: "Slika 3 prikazuje…" is a sentence. */
const PICTURE_CAPTION = /^\s*slika\s+\d+(?:[.-]\d+)*\s*[.:–-]\s+(\S[^]*)$/iu;
/** The title of a caption without its "Slika 3.", which the editor writes and numbers itself; empty when the text is not a caption. */
export function captionTitle(text: string | null): string {
  const title = (PICTURE_CAPTION.exec(text ?? "")?.[1] ?? "").replace(/\s+/gu, " ").trim();
  return title.length <= TITLE_LENGTH && !/^\p{Ll}/u.test(title) ? title : "";
}

/** A title holds plain text: Word's bold or italic caption may become one, a caption with a note, a link or a source of its own may not. */
const plainMark = (mark: Mark) => ["bold", "italic", "underline", "imported"].includes(mark.type.name) || (mark.type.name === "paste" && mark.attrs.sourceId === null);
function captionOf(block: PmNode | null | undefined): string | null {
  if (block?.type.name !== "paragraph" || block.content.content.some((child) => !child.isText || !child.marks.every(plainMark))) return null;
  return captionTitle(block.textContent) ? block.textContent : null;
}

let nextId = 1;

/** Where the marks stand after the paste. A picture in a table stays a mark: a cell holds no picture. */
export function findMissing(doc: PmNode, from: number, to: number, pictures: readonly LeftOut[]): Missing[] {
  const found: Missing[] = [];
  const waiting = pictures.filter((p) => !p.inTable);
  const blocks: { node: PmNode; text: string; start: number }[] = [];
  doc.nodesBetween(0, doc.content.size, (node, pos) => {
    if (!node.isTextblock) return true;
    blocks.push({ node, text: textOf(node), start: pos + 1 });
    return false;
  });
  blocks.forEach(({ text, start }, index) => {
    let at = Math.max(0, from - start);
    while (waiting.length > 0) {
      const { label, file } = waiting[0]!;
      const mark = missingPicture(label);
      const hit = text.indexOf(mark, at);
      if (hit < 0 || start + hit + mark.length > to) return;
      at = hit + mark.length;
      waiting.shift();
      // Only a caption that came with the same paste, right under its picture; what the student had there before stays.
      const under = text.slice(at).trim() === "" && start + text.length + 1 === (blocks[index + 1]?.start ?? 0) - 1 ? blocks[index + 1]! : null;
      const caption = under && under.start + under.text.length <= to ? captionOf(under.node) : null;
      // Word seldom describes a picture; the caption under it does.
      const below = (text.slice(at).trim() || blocks[index + 1]?.text || "").trim();
      found.push({ id: nextId++, mark, name: short(label || (CAPTION.test(below) ? below : "")), from: start + hit, to: start + at, file, caption });
    }
  });
  return found;
}

/** The marks moved through a change; one the change touched is no longer followed. */
export function follow(missing: readonly Missing[], tr: Transaction): Missing[] {
  return missing.flatMap((m) => {
    const from = tr.mapping.map(m.from, 1);
    const to = tr.mapping.map(m.to, -1);
    return to - from === m.mark.length && standsAt(tr.doc, m.mark, from) ? [{ ...m, from, to }] : [];
  });
}

function standsAt(doc: PmNode, mark: string, from: number): boolean {
  if (from + mark.length > doc.content.size) return false;
  const $from = doc.resolve(from);
  return $from.parent.isTextblock && textOf($from.parent).startsWith(mark, $from.parentOffset);
}

/**
 * The picture in the place of its mark, as an undo step of its own: Poništi brings the mark back and keeps the pasted
 * text. Null when the mark is gone or its place takes no picture; the text then stays as it is.
 * Without a title given, Word's caption under the mark becomes it, unless the student changed it meanwhile. With a title
 * that caption goes: its text would stand there twice.
 */
export function placePicture(state: EditorState, at: Pick<Missing, "mark" | "from" | "to" | "caption">, picture: Uploaded & { title?: string; alt?: string }): Transaction | null {
  if (!standsAt(state.doc, at.mark, at.from)) return null;
  const { image, paragraph } = state.schema.nodes;
  const $from = state.doc.resolve(at.from);
  const { depth } = $from;
  if (!image || !paragraph || depth === 0) return null;
  const holder = $from.node(depth - 1);
  const index = $from.index(depth - 1);
  if (!holder.canReplaceWith(index, index, image)) return null;
  const text = textOf($from.parent);
  const before = text.slice(0, $from.parentOffset).trim() !== "";
  const after = text.slice($from.parentOffset + at.mark.length).trim() !== "";
  const end = $from.after();
  const under = state.doc.resolve(end).nodeAfter;
  // One the student has changed meanwhile is theirs and stays.
  const intact = !after && at.caption !== null && captionOf(under) === at.caption;
  const { title = intact ? captionTitle(at.caption) : "", alt, ...file } = picture;
  // Alternative text is a v5 attribute, separate from the shared v4 image fields.
  if (alt !== undefined && (!image.spec.attrs?.alt || !isAllowedTrimmedText(alt, MAX_IMAGE_ALT_CODE_POINTS))) return null;
  const fields = validBlockAtom("image", { widthPercent: 100, align: "center", landscape: false, ...file, ...(title ? { title } : {}) });
  if (!fields) return null;
  const node = image.create({ ...blockAtomToAttrs(fields), ...(alt ? { alt } : {}) });
  const caption = intact && title ? under : null;
  // Whoever stands in the caption, as right after a paste that ends with it, gets its line, empty, under the picture.
  const inside = caption !== null && state.selection.from > end && state.selection.to < end + caption.nodeSize;
  const next = caption && !inside ? state.doc.resolve(end + caption.nodeSize).nodeAfter : under;
  // After the last text of a block there is always a line to write on.
  const last = next?.isTextblock && !next.type.spec.code ? [node] : [node, paragraph.create()];
  const tr = closeHistory(state.tr);
  if (caption && inside) tr.delete(end + 1, end + caption.nodeSize - 1).setSelection(TextSelection.create(tr.doc, end + 1));
  else if (caption) tr.delete(end, end + caption.nodeSize);
  if (before && after) tr.replaceWith(at.from, at.to, node);
  else if (after) tr.delete(at.from, at.to).insert($from.before(), node);
  else if (!before) tr.replaceWith($from.before(), end, last);
  else {
    const place = end - at.mark.length;
    tr.delete(at.from, at.to).insert(place, last);
    // Whoever writes on right after the paste writes under the picture, as they did behind its mark.
    if (state.selection.empty && state.selection.head === at.to) tr.setSelection(Selection.near(tr.doc.resolve(place + node.nodeSize), 1));
  }
  return asAppChange(tr);
}
