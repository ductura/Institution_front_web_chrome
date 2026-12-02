// ED-CIJELI plan step 7 (prototype review2.js digest(), digestText()): the one-page summary of the work, composed from
// the text as it is now. Only what the page reads is in it: title, size, structure, hypotheses (H1, H2 ...) and the
// start of the conclusion. Comments, sources and the changes since the last send are not read here, so the dialog
// says so instead of showing a number.
import { CITATION_MARK, wordCount, type ReviewDoc } from "../../../../../../src/components/editor/review/model";

export type DigestRow = { readonly title: string; readonly words: number; readonly citations: number };
export type Digest = {
  readonly title: string;
  readonly words: number;
  readonly rows: readonly DigestRow[];
  readonly hypotheses: readonly string[];
  readonly conclusionStart: string;
};

const clean = (text: string) => text.replaceAll(CITATION_MARK, "").replace(/\s+/g, " ").trim();
const CONCLUSION = /zaklju/i;
const bodyWords = (doc: ReviewDoc, from: number, end: number) =>
  doc.blocks.slice(from, end).reduce((n, b) => n + (b.kind === "heading" ? 0 : wordCount(clean(b.text))), 0);

export function workDigest(doc: ReviewDoc): Digest {
  const title = doc.chapters.find((c) => c.level === 1)?.title ?? "";
  const second = doc.chapters.filter((c) => c.level === 2);
  const rows = second.map((c) => ({
    title: `${c.number} ${c.title}`.trim(),
    words: bodyWords(doc, c.block + 1, c.end),
    citations: doc.blocks.slice(c.block + 1, c.end).reduce((n, b) => n + b.citations, 0),
  }));
  const hypotheses = [...new Set(doc.blocks.map((b) => b.text).join(" ").match(/\bH\d\b/g) ?? [])].sort();
  const conclusion = second.find((c) => CONCLUSION.test(c.title));
  const first = conclusion ? doc.blocks.slice(conclusion.block + 1, conclusion.end).find((b) => b.kind === "paragraph") : undefined;
  const sentences = first ? (clean(first.text).match(/[^.!?]+[.!?]*/g) ?? []) : [];
  return { title, words: bodyWords(doc, 0, doc.blocks.length), rows, hypotheses, conclusionStart: sentences.slice(0, 2).map((s) => s.trim()).join(" ") };
}
