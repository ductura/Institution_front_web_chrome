// LM-N9-WEB: a draft of the defense slides from the structure of the work. Lekta has nothing for presentations
// (checked in packages/lekta), so this is new code over the slides model of editor-core. It only takes what the
// work already holds (title, the thread's question, headings, the first sentences of a chapter, the hypothesis
// labels); it writes nothing for the student, and whatever it shortens or leaves out it counts.
import {
  isSlideText, MAX_HEADING_CODE_POINTS, MAX_LIST_ITEM_CODE_POINTS, MAX_LIST_ITEMS, MAX_NOTES_CODE_POINTS, MAX_SLIDE_PARAGRAPH_CODE_POINTS,
  MAX_SLIDES, SLIDES_DOCUMENT_KIND, SLIDES_SCHEMA_VERSION, validateSlidesDocument, type Slide, type SlideBlock, type SlideLayout,
  type SlidesDocument,
} from "../../../../../editor-core/src/slides/index.ts";
import { aliasesOf } from "../lekta-core/sections";
import { normalize, normalizedWithoutLeadingNumber } from "../lekta-core/text";
import { defenseInputOf, opening, type DefenseNode } from "../mentor/defense-model";

import { defenseSlidesHr as t } from "./messages.hr";

export type SlidesDraft = { readonly document: SlidesDocument; readonly shortened: number; readonly omitted: number };

/** Parts of a work that are not presented: front matter, lists and the sources. */
const SKIPPED = ["sažetak", "abstract", "ključne riječi", "keywords", "izjava o izvornosti", "popis kratica", "popis slika", "popis tablica", "prilozi", "literatura", "sadržaj"]
  .flatMap(aliasesOf);

type Chapter = { title: string; firstParagraph: string | null; subheadings: string[] };

/** The presented chapters (heading level 2) with their direct subheadings (level 3). */
function chaptersOf(doc: DefenseNode): Chapter[] {
  // One list per titled chapter, in the order of `defenseInputOf`; an untitled chapter holds no place.
  const lists: string[][] = [];
  let open: string[] | null = null;
  doc.forEach((node) => {
    if (node.type.name !== "heading") return;
    const text = node.textContent.trim();
    if (node.attrs.level === 1) open = null;
    else if (node.attrs.level === 2) {
      open = text === "" ? null : [];
      if (open !== null) lists.push(open);
    } else if (node.attrs.level === 3 && text !== "") open?.push(text);
  });
  return defenseInputOf(doc, "").chapters
    .map((c, i) => ({ ...c, subheadings: lists[i] ?? [] }))
    // The whole title, not its start: "Izvori onečišćenja" is a chapter, "Izvori" is the list of sources.
    .filter((c) => !SKIPPED.includes(normalize(c.title)) && !SKIPPED.includes(normalizedWithoutLeadingNumber(c.title)));
}

export function slidesDraftOf(doc: DefenseNode, question: string, newId: () => string): SlidesDraft {
  let shortened = 0;
  /** One line of allowed text, at most `max` code points; a cut is marked with "…" and counted. */
  const line = (raw: string, max: number): string => {
    const clean = [...raw.normalize("NFC")].map((c) => (isSlideText(c, 1, false) ? c : " ")).join("").replace(/\s+/gu, " ").trim();
    const points = [...clean];
    if (points.length <= max) return clean;
    shortened += 1;
    const cut = points.slice(0, max - 1).join("");
    const space = cut.lastIndexOf(" ");
    return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
  };
  const block = (type: "heading" | "paragraph", slot: "title" | "subtitle" | "body", text: string): SlideBlock => ({ type, slot, id: newId(), text });
  const list = (items: readonly string[]): SlideBlock => ({ type: "list", slot: "body", id: newId(), items: items.map((i) => line(i, MAX_LIST_ITEM_CODE_POINTS)) });
  const slide = (title: string, rest: SlideBlock[] = [], notes = "", layout: SlideLayout = "titleContent"): Slide => ({
    id: newId(), layout, blocks: [block("heading", "title", line(title, MAX_HEADING_CODE_POINTS)), ...rest], ...(notes === "" ? {} : { notes }),
  });
  /** A list longer than one slide holds goes on to continuation slides. */
  const listed = (title: string, items: readonly string[], notes = ""): Slide[] => {
    const out: Slide[] = [];
    for (let at = 0; at < items.length; at += MAX_LIST_ITEMS) {
      out.push(slide(at === 0 ? title : t.continued.replace("{title}", title), [list(items.slice(at, at + MAX_LIST_ITEMS))], at === 0 ? notes : ""));
    }
    return out;
  };

  const input = defenseInputOf(doc, question);
  const chapters = chaptersOf(doc);
  const asked = line(input.question, MAX_SLIDE_PARAGRAPH_CODE_POINTS);
  const head: Slide[] = [slide(input.title ?? t.noTitle, asked === "" ? [] : [block("paragraph", "subtitle", asked)], "", "title")];
  if (chapters.length > 0) head.push(...listed(t.agenda, chapters.map((c) => c.title)));
  const body: Slide[] = chapters.flatMap((c) => {
    const said = c.firstParagraph === null ? "" : line(opening(c), Math.min(MAX_NOTES_CODE_POINTS, MAX_SLIDE_PARAGRAPH_CODE_POINTS));
    if (c.subheadings.length > 0) return listed(c.title, c.subheadings, said);
    return [slide(c.title, said === "" ? [] : [block("paragraph", "body", said)])];
  });
  const tail: Slide[] = [
    ...(input.hypotheses.length > 0 ? listed(t.hypotheses, input.hypotheses) : []),
    slide(t.limits),
    slide(t.thanks),
  ];
  const room = Math.max(0, MAX_SLIDES - head.length - tail.length);
  const slides = [...head, ...body.slice(0, room), ...tail].slice(0, MAX_SLIDES);
  const checked = validateSlidesDocument({ documentKind: SLIDES_DOCUMENT_KIND, schemaVersion: SLIDES_SCHEMA_VERSION, slides });
  if (!checked.ok) throw new Error(`slides draft refused: ${checked.errors[0]?.code}`);
  return { document: checked.doc, shortened, omitted: head.length + body.length + tail.length - slides.length };
}

/** Titles on their own lines, content indented by a tab: an outline a presentation program takes as slides. */
export function slidesOutline(document: SlidesDocument): string {
  return document.slides.flatMap((s) => s.blocks.flatMap((b) => {
    if (b.type === "list") return b.items.map((item) => `\t${item}`);
    if (b.type === "image") return [];
    return [b.slot === "title" ? b.text : `\t${b.text}`];
  })).join("\n");
}
