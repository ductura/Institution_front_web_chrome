// WEB-V17-TEMPLATE-START: what the student gets when a work starts under a faculty
// template (student.assignment-template.get): the title page and empty sections as
// editor-v1 blocks (headings and paragraphs only; v3 goes through PIL-K-SHEMA-V3).
// Pure: the server's answer in, blocks out. Nothing is made up when there is none.
// A section is a chapter, so its heading is level 2 (HELP_CHAPTER_LEVEL): in this editor
// heading 1 is the title of the work, and the writing help reads chapters at level 2.

import { HELP_CHAPTER_LEVEL } from "../../editor/left/chapter-help";

export const TITLE_FIELDS = ["title", "author", "mentor", "course", "date"] as const;
export type TitleField = (typeof TITLE_FIELDS)[number];

export type WorkTemplate = {
  readonly version: number;
  readonly titlePage: readonly TitleField[];
  readonly sections: readonly { readonly title: string; readonly hint: string }[];
  readonly citationStyle: "fpzg";
};

export type TemplateRead =
  | { readonly kind: "ready"; readonly template: WorkTemplate }
  /** 404: no template pinned to the assignment, or not this student's; both read the same. */
  | { readonly kind: "none" }
  /** 401: the session is over; said as that, not as "unavailable". */
  | { readonly kind: "signedOut" }
  /** Loading failed: said as such, never as "no template". */
  | { readonly kind: "unavailable" };

export type Block = {
  readonly type: "heading" | "paragraph";
  /** `align` is the v5 paragraph's; an older sheet's schema drops it (ProseMirror keeps only known attributes). */
  readonly attrs?: { readonly level?: number; readonly align?: "center" };
  readonly content?: readonly { readonly type: "text"; readonly text: string }[];
};

/**
 * ED-POCETNI-PAPIR: what the page already knows about the work. A known value is written into the
 * title page; an unknown one keeps the label for the student to fill in. Nothing is made up.
 */
export type TitleFacts = {
  readonly title?: string | null;
  readonly author?: string | null;
  readonly course?: string | null;
  readonly mentor?: string | null;
  /** The institution the session belongs to (university or faculty, one name today). */
  readonly institution?: string | null;
  /** The kind of work in words, e.g. "Završni rad". */
  readonly kind?: string | null;
};

const MAX_SECTIONS = 30;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** The server's body as a template, or null when its shape is not the contract's. */
export function parseTemplate(body: unknown): WorkTemplate | null {
  if (!isRecord(body) || !Number.isInteger(body.version) || (body.version as number) < 1) return null;
  if (body.citationStyle !== "fpzg" || !Array.isArray(body.titlePage) || !Array.isArray(body.sections)) return null;
  if (body.sections.length > MAX_SECTIONS) return null;
  const titlePage = body.titlePage;
  if (!titlePage.every((f): f is TitleField => (TITLE_FIELDS as readonly unknown[]).includes(f))) return null;
  const sections: { title: string; hint: string }[] = [];
  for (const s of body.sections) {
    if (!isRecord(s) || typeof s.title !== "string" || typeof s.hint !== "string" || s.title.trim() === "") return null;
    sections.push({ title: s.title, hint: s.hint });
  }
  return { version: body.version as number, titlePage, sections, citationStyle: "fpzg" };
}

const text = (value: string): Block["content"] => (value === "" ? undefined : [{ type: "text", text: value }]);

const known = (value: string | null | undefined): string => (value ?? "").trim();
const centred = (value: string): Block => ({ type: "paragraph", attrs: { align: "center" }, content: text(value) });

/**
 * ED-POCETNI-PAPIR: the title page in the usual Croatian order (Lekta's generic title page:
 * institution, course, author, title, kind of work, mentor, date), centred. Only the fields the
 * faculty template asks for are written, plus the institution and the kind of work when the page
 * knows them. The title is heading 1, the work's title in this editor. The date stays a label: it
 * is filled in when the work is handed in. No title page in the template, no title page here.
 */
export function titlePageBlocks(fields: readonly TitleField[], labels: Readonly<Record<TitleField, string>>, facts: TitleFacts = {}): readonly Block[] {
  if (fields.length === 0) return [];
  const asks = (f: TitleField) => fields.includes(f);
  const field = (f: TitleField, value: string): Block => centred(value === "" ? `${labels[f]}: ` : value);
  const blocks: Block[] = [];
  if (known(facts.institution)) blocks.push(centred(known(facts.institution)));
  if (asks("course")) blocks.push(field("course", known(facts.course)));
  if (asks("author")) blocks.push(field("author", known(facts.author)));
  if (asks("title")) {
    const title = known(facts.title);
    blocks.push(title === ""
      ? field("title", "")
      : { type: "heading", attrs: { level: 1, align: "center" }, content: text(title) });
  }
  if (known(facts.kind)) blocks.push(centred(known(facts.kind)));
  // The mentor keeps the label even when known, as on every Croatian title page ("Mentor: …").
  if (asks("mentor")) blocks.push(centred(`${labels.mentor}: ${known(facts.mentor)}`));
  if (asks("date")) blocks.push(field("date", ""));
  return blocks;
}

/**
 * The title page (see titlePageBlocks) and one heading plus one paragraph holding the hint
 * for each section. Hints are guidance, so they are paragraphs the student overwrites; an
 * empty hint leaves an empty paragraph.
 */
export function templateBlocks(template: WorkTemplate, labels: Readonly<Record<TitleField, string>>, facts: TitleFacts = {}): readonly Block[] {
  const page = titlePageBlocks(template.titlePage, labels, facts);
  const sections = template.sections.flatMap((s): Block[] => [
    { type: "heading", attrs: { level: HELP_CHAPTER_LEVEL }, content: text(s.title) },
    { type: "paragraph", content: text(s.hint) },
  ]);
  return [...page, ...sections];
}

/**
 * F4-V17-R01: what an opened work with no text starts with. The skeleton when the template
 * was read; null (an empty sheet, as before) for no template, a signed-out session or a failed
 * read. Nothing is made up, and a read that throws leaves the sheet empty.
 */
export function startContentFor(
  read: (assignmentId: string) => Promise<TemplateRead>,
  labels: Readonly<Record<TitleField, string>>,
  facts: TitleFacts = {},
): (assignmentId: string) => Promise<readonly Block[] | null> {
  return async (assignmentId) => {
    let answer: TemplateRead;
    try { answer = await read(assignmentId); } catch { return null; }
    if (answer.kind !== "ready") return null;
    const blocks = templateBlocks(answer.template, labels, facts);
    return blocks.length === 0 ? null : blocks;
  };
}
