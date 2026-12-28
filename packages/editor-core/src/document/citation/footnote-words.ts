// ED-POB-38: what a footnote says when its `content` (document v4) holds formatted text and citations. Pure. `text`
// of such a note leaves its citations out, so a reader that shows only `text` would drop a source without a word.
import type { CitationNodeV3, FootnoteContentNode } from "../document/schema";

export type FootnoteLike = { readonly text: string; readonly content?: readonly FootnoteContentNode[] | null | undefined };

/** The words of a note in one line, each citation in its place as `cite` writes it. */
export function footnoteWords(note: FootnoteLike, cite: (citation: CitationNodeV3) => string): string {
  if (!note.content) return note.text;
  return note.content.map((node) => (node.type === "text" ? node.text : cite(node))).join("");
}

/**
 * The inline nodes in the order a reader meets them: a footnote with `content` gives its content at its own place, as
 * the server counts citations. Children without such a footnote come back as they are, the same array.
 */
export function withFootnoteContent<T extends { readonly type: string }>(children: readonly T[]): readonly T[] {
  const contentOf = (node: T) => (node.type === "footnote" ? (node as unknown as FootnoteLike).content : undefined);
  return children.some((node) => contentOf(node))
    ? children.flatMap((node) => (contentOf(node) as unknown as readonly T[] | undefined) ?? [node])
    : children;
}
