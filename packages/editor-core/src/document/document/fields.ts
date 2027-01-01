/**
 * What a field of the text (v5, ED-POB-132) shows. The document stores only the
 * kind, so every reader works the value out here, from the document it shows:
 * the same work gives the same chapter and the same number of words everywhere.
 */
import type { DocumentNodeV4, FieldKind, FieldNode, InlineNodeV4 } from "./schema";
import { documentWordCountV4 } from "./consumers-v4";

/** Shown in place of a value a reader cannot know: the date of a version without one, the pages of a sheet without pages. */
export const FIELD_LABELS: Record<FieldKind, string> = {
  date: "[datum]",
  chapter: "[poglavlje]",
  pageCount: "[broj stranica]",
  wordCount: "[broj riječi]",
};

type WithNodes = { readonly nodes: readonly DocumentNodeV4[] };

/** "31. 12. 2026.", by the clock of Zagreb; null for a time that is not one. */
export function fieldDate(at: Date | string | null | undefined): string | null {
  const time = at === null || at === undefined ? Number.NaN : new Date(at).getTime();
  if (Number.isNaN(time)) return null;
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Zagreb", day: "numeric", month: "numeric", year: "numeric" }).formatToParts(time);
  const part = (type: string) => Number(parts.find((one) => one.type === type)?.value);
  return `${part("day")}. ${part("month")}. ${part("year")}.`;
}

/**
 * The title of the chapter each block stands in, by the id of the block: the
 * last heading of level 1 above it, and for a heading strictly above it. A
 * block before the first chapter has none. A field in a title adds nothing to
 * it, so a title can never show itself.
 */
export function fieldChapters(document: WithNodes): ReadonlyMap<string, string> {
  const chapters = new Map<string, string>();
  let title = "";
  for (const node of document.nodes) {
    chapters.set(node.id, title);
    if (node.type === "box") for (const child of node.children) chapters.set(child.id, title);
    if (node.type === "heading" && node.level === 1) {
      title = node.children.map((child) => (child.type === "text" ? child.text : "")).join("").trim();
    }
  }
  return chapters;
}

/**
 * The text of each field of `document`, by the node itself. `at` is when the
 * shown version was saved; a sheet without pages has no number of pages.
 */
export function fieldTexts(document: WithNodes, at?: Date | string | null): (field: FieldNode) => string {
  const texts = new Map<FieldNode, string>();
  let chapters: ReadonlyMap<string, string> | undefined;
  let words: string | undefined;
  const read = (id: string, children: readonly InlineNodeV4[]) => {
    for (const child of children) {
      if (child.type !== "field") continue;
      if (child.field === "date") texts.set(child, fieldDate(at) ?? FIELD_LABELS.date);
      if (child.field === "chapter") texts.set(child, (chapters ??= fieldChapters(document)).get(id) ?? "");
      if (child.field === "wordCount") texts.set(child, (words ??= String(documentWordCountV4(document))));
    }
  };
  for (const node of document.nodes) {
    if (node.type === "box") for (const child of node.children) read(child.id, child.children);
    else if ("children" in node) read(node.id, node.children);
  }
  return (field) => texts.get(field) ?? FIELD_LABELS[field.field];
}
