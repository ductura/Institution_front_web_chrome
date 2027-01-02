// ED-POB-123: what stands in the head and foot of each drawn page, as `heading.section` says (contract document-schema-v5 §2.22).
// An absent key goes on from the section before; before the first one the faculty's format holds. The export does the same
// (Word's own fields), so this is only the view: nothing is written back.
import type { Node as PmNode } from "@tiptap/pm/model";

import { pageLabel } from "@/components/editor/pages/page-label";
import type { DocumentSection, RunningLine, RunningPages, RunningPart } from "../../../../../editor-core/src/document/document/section-v5";
import type { Break } from "./paged";

/** Left, middle and right place. */
export type RunningText = readonly [string, string, string];

/** `null`: the sections say nothing there, so the page keeps what the faculty's format prints. */
export type RunningPage = { readonly header: RunningText | null; readonly footer: RunningText | null };

export type SectionHeading = {
  readonly pos: number;
  readonly level: number;
  readonly text: string;
  readonly section: DocumentSection | null;
};

export function sectionHeadings(doc: PmNode): SectionHeading[] {
  const out: SectionHeading[] = [];
  doc.forEach((node, pos) => {
    if (node.type.name !== "heading") return;
    out.push({ pos, level: Number(node.attrs.level ?? 1), text: node.textContent, section: (node.attrs.section as DocumentSection | null) ?? null });
  });
  return out;
}

/** The binding edge of the sheet in centimetres. The view has one width, so the first section that sets it holds for all. */
export function gutterCm(headings: readonly SectionHeading[]): number {
  const twips = headings.find((h) => h.section?.gutter !== undefined)?.section?.gutter ?? 0;
  return twips / 567;
}

const format = (value: number, numbering: NonNullable<DocumentSection["pageNumbering"]>["format"]) => {
  if (numbering === "decimal") return String(value);
  const roman = String(pageLabel(value, Infinity, true) ?? value);
  return numbering === "lowerRoman" ? roman.toLowerCase() : roman;
};

/**
 * The head and foot of every page and the number it prints. `labels` are the numbers of the faculty's format, `before` the
 * pages ahead of the text (title page, contents), which Word counts in "od Y" and in the parity of a page.
 */
export function runningPages(
  headings: readonly SectionHeading[],
  drawn: { readonly breaks: readonly Break[]; readonly pages: number; readonly labels: readonly (string | number | null)[] },
  before: number,
): { readonly labels: (string | number | null)[]; readonly running: RunningPage[] } | null {
  if (!headings.some((h) => h.section)) return null;
  const pageOf = (pos: number) => 1 + drawn.breaks.filter((b) => b.pos <= pos).length;
  const opening = new Map<number, DocumentSection>();
  for (const h of headings) {
    if (!h.section) continue;
    const page = pageOf(h.pos);
    opening.set(page, { ...opening.get(page), ...h.section });
  }
  const chapters = headings.filter((h) => h.level === 1 && h.text.trim());
  const total = drawn.pages + before;

  let state: DocumentSection = {};
  // How far the section's own numbers stand from the place of the page in the file.
  let shift: number | null = null;
  let chapter = "";
  const labels: (string | number | null)[] = [];
  const running: RunningPage[] = [];
  for (let page = 1; page <= drawn.pages; page++) {
    const opened = opening.get(page);
    if (opened) state = { ...state, ...opened };
    const here = chapters.filter((h) => pageOf(h.pos) === page);
    const shown = here[0]?.text ?? chapter;
    chapter = here.at(-1)?.text ?? chapter;

    const place = page + before;
    const numbering = state.pageNumbering;
    if (opened?.pageNumbering?.start !== undefined) shift = opened.pageNumbering.start - place;
    else if (numbering && shift === null) shift = 0;
    const value = place + (shift ?? 0);
    const label = numbering ? format(value, numbering.format) : drawn.labels[page - 1] ?? null;
    labels.push(label);

    const line = (pages: RunningPages | undefined): RunningText | null => {
      if (!pages) return null;
      const picked: RunningLine | undefined = (opened ? pages.first : undefined) ?? (value % 2 === 0 ? pages.even : undefined) ?? pages.default;
      const text = (parts: readonly RunningPart[] | undefined) => (parts ?? []).map((part) =>
        part.type === "text" ? part.text : part.type === "chapter" ? shown : part.type === "pageCount" ? String(total)
          : String(label ?? value)).join("");
      return [text(picked?.left), text(picked?.center), text(picked?.right)];
    };
    running.push({ header: line(state.headers), footer: line(state.footers) });
  }
  return { labels, running };
}
