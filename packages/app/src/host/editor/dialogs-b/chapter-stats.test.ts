import { expect, it } from "vitest";
import { docParts } from "../ogl-alati/doc-parts";
import { countWorkWords } from "../ogl-alati/word-count";
import { chapterStats } from "./chapter-stats";

const text = (value: string) => ({ type: "text", text: value });
const heading = { type: "heading", content: [text("Isti naslov")] };
const paragraph = { type: "paragraph", content: [text("Dva izraza")] };

it("E03 counts preamble, repeated headings, empty chapters and footnotes exactly once", () => {
  const blocks = [
    paragraph, heading,
    { type: "paragraph", content: [text("Riječ"), { type: "footnote", attrs: { text: "dvije riječi", content: null } }] },
    heading, heading, paragraph,
    { ...paragraph, attrs: { generated: true } }, { ...paragraph, attrs: { chapter: "refs" } },
  ];
  const stats = chapterStats(blocks);
  expect(stats).toEqual({ before: 2, chapters: [3, 0, 2] });
  const total = countWorkWords(blocks, docParts({ content: blocks }).footnotes);
  expect(stats.chapters.reduce((sum, n) => sum + n, stats.before)).toBe(total.words);
});

it("E03 keeps text without headings out of the first chapter", () => {
  expect(chapterStats([paragraph])).toEqual({ before: 2, chapters: [] });
  expect(chapterStats([heading, paragraph])).toEqual({ before: 0, chapters: [2] });
});

it("E03 counts a styled footnote once and separates the following paragraph", () => {
  const footnote = { type: "footnote", attrs: {
    text: "dvije riječi", content: [{ type: "text", text: "dvije riječi", marks: [{ type: "bold" }] }],
  } };
  const blocks = [heading, { type: "paragraph", content: [text("Riječ"), footnote] }, paragraph, heading, paragraph];
  expect(chapterStats(blocks)).toEqual({ before: 0, chapters: [5, 2] });
  expect(countWorkWords(blocks, docParts({ content: blocks }).footnotes)).toMatchObject({ words: 7, footnoteWords: 2 });
});
