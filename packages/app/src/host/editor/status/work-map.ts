import type { EditorState } from "@tiptap/pm/state";
import { headingPosition } from "../../../../../editor-core/src/outline/index";
import { chapterRange, onlyChapterKey } from "../left/only-chapter";
import { countWords } from "../ogl-alati/word-count";
import { workMapHr as t } from "./work-map.hr";

type Block = { pos: number; words: number; preview: string; index: number };
type Chapter = { title: string; blocks: Block[] };

/** Positions belong only to this document and this visibility filter. */
export function workMap(state: EditorState) {
  const { doc } = state;
  const key = onlyChapterKey(state);
  const pos = key === null ? null : headingPosition(state, key);
  const range = pos === null ? null : chapterRange(doc, pos);
  const chapters: Chapter[] = [];
  const headings: { level: number; title: string }[] = [];
  let chapter: Chapter | undefined;
  let longest = 0;
  let count = 0;
  if (key === null || range) {
    doc.nodesBetween(range?.start ?? 0, range?.end ?? doc.content.size, (node, offset, container) => {
      if (container === doc && node.type.name === "heading") {
        const level = Number(node.attrs.level);
        while (headings.length && headings.at(-1)!.level >= level) headings.pop();
        headings.push({ level, title: node.textContent.trim() || t.untitled });
        chapter = undefined;
        return false;
      }
      if (node.type.name !== "paragraph") return !node.isTextblock;
      if (!chapter) {
        chapter = { title: headings.map((h) => h.title).join(" › ") || t.start, blocks: [] };
        chapters.push(chapter);
      }
      const text = node.textBetween(0, node.content.size, " ", " ").trim();
      const words = countWords(text);
      longest = Math.max(longest, words);
      chapter.blocks.push({ pos: offset, words, preview: text.length > 200 ? text.slice(0, 200) + "…" : text, index: count++ });
      return false;
    });
  }
  return { chapters, longest, count, current: (next: EditorState) => next.doc === doc && onlyChapterKey(next) === key };
}
export type WorkMapSnapshot = ReturnType<typeof workMap>;
