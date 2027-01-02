// WEB-KOSTUR-RADA: the full skeleton of a new work from the rule profile: title, declaration, abstract (in English
// too where the profile asks for it),
// key words, chapters and literature. Only headings and bracketed hints go in; nothing leaves the browser.
// Applied to an empty work only, in one transaction, never over text the student wrote.
import type { Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";

import { asAppChange } from "@/components/editor/origin/origin-tracker";

import { workPartsMessages } from "@/components/editor/parts/messages.hr";

import { timelineHr } from "../table/timeline.messages.hr.ts";
import { GENERAL_PROFILE, type RuleProfile } from "../rules/profiles";
import { newWorkSkeletonMessages as t } from "./messages.hr";

export type SkeletonPart =
  | { readonly type: "heading"; readonly level: 1 | 2; readonly text: string; readonly key: string }
  | { readonly type: "paragraph"; readonly text: string }
  | { readonly type: "table"; readonly title: string; readonly rows: readonly (readonly string[])[] }
  | { readonly type: "pageBreak" };

/** Sections of the profile that are not chapters: the skeleton places them itself, or another tool makes them. */
const NOT_CHAPTERS: ReadonlySet<string> = new Set(["naslovnica", "sažetak", "sazetak", "abstract", "summary", "ključne riječi", "kljucne rijeci", "literatura", "izjava", "sadržaj", "sadrzaj"]);
export const DEFAULT_CHAPTERS = ["Uvod", "Razrada", "Zaključak"] as const;

const normal = (s: string) => s.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/\s+/g, " ");
const titleOf = (key: string) => { const k = key.trim(); return k.charAt(0).toUpperCase() + k.slice(1); };

/** Chapter titles: the profile's own chapters (Uvod first, Zaključak last), or the default three. */
export function chapterTitles(profile: RuleProfile | null): string[] {
  const own = (profile?.sections ?? []).filter((s) => s.trim() && !NOT_CHAPTERS.has(normal(s))).map(titleOf);
  const unique = own.filter((c, i) => own.findIndex((d) => normal(d) === normal(c)) === i);
  const has = (name: string) => unique.some((c) => normal(c) === name);
  const intro = has("uvod") ? [] : ["Uvod"];
  const end = has("zakljucak") ? [] : ["Zaključak"];
  const middle = unique.filter((c) => normal(c) !== "uvod" && normal(c) !== "zakljucak");
  const body = middle.length > 0 ? middle : ["Razrada"];
  const ordered = [...intro, ...unique.filter((c) => normal(c) === "uvod"), ...body, ...unique.filter((c) => normal(c) === "zakljucak"), ...end];
  return ordered;
}

const asksEnglish = (profile: RuleProfile | null) => (profile?.sections ?? []).some((s) => ["abstract", "summary"].includes(normal(s)));

const asksContents = (profile: RuleProfile | null) => (profile?.sections ?? []).some((s) => normal(s) === "sadrzaj");

/**
 * "profile" follows the rule profile; the others are the same for every profile: the technical report (EF-223), the
 * work made of articles (ED-NOV-06) and the case report (ED-NOV-07).
 */
export type SkeletonTemplate = "profile" | "technical" | "articles" | "case";

const FRAME = new Set(["uvod", "zakljucak"]);

/** EF-31: each rubric criterion becomes a question under one body chapter, spread over them in rubric order. */
function questionsByChapter(chapters: readonly string[], criteria: readonly string[]): ReadonlyMap<string, readonly string[]> {
  const body = chapters.filter((c) => !FRAME.has(normal(c)));
  const by = new Map<string, string[]>();
  criteria.forEach((criterion, i) => {
    const chapter = body[Math.floor((i * body.length) / criteria.length)]!;
    by.set(chapter, [...(by.get(chapter) ?? []), criterion]);
  });
  return by;
}

/** The parts of a template that does not follow the profile. The empty fields are bracketed hints, like every other. */
function fixedParts(template: "articles" | "case", h2: (text: string, key: string) => SkeletonPart, para: (text: string) => SkeletonPart): SkeletonPart[] {
  const title: SkeletonPart = { type: "heading", level: 1, text: t.hints.title, key: "cover" };
  const section = (s: { readonly key: string; readonly title: string; readonly hints: readonly string[] }) => [h2(s.title, s.key), ...s.hints.map(para)];
  const literature = [h2(t.parts.literature, "literature"), para(t.hints.literature)];
  if (template === "articles") return [title, ...t.articles.flatMap(section), ...literature];
  const timeline: SkeletonPart = { type: "table", title: timelineHr.title, rows: [[timelineHr.date, timelineHr.event], ...Array.from({ length: 4 }, () => ["", ""])] };
  return [title, ...t.caseReport.flatMap((s) => (s.key === "case" ? [...section(s), timeline] : section(s))), ...literature];
}

/** The parts in document order; pure: the same profile, template and criteria give the same parts. */
export function skeletonParts(profile: RuleProfile | null, template: SkeletonTemplate = "profile", criteria: readonly string[] = []): SkeletonPart[] {
  if (template === "technical") {
    return [
      { type: "heading", level: 1, text: t.hints.title, key: "cover" },
      ...t.technical.flatMap((s): SkeletonPart[] => [{ type: "heading", level: 2, text: s.title, key: s.key }, { type: "paragraph", text: s.hint }]),
    ];
  }
  const h2 = (text: string, key: string): SkeletonPart => ({ type: "heading", level: 2, text, key });
  const para = (text: string): SkeletonPart => ({ type: "paragraph", text });
  if (template === "articles" || template === "case") return fixedParts(template, h2, para);
  const p = profile ?? GENERAL_PROFILE;
  // "Dijelovi rada" reads the declaration only as the level-2 heading with its own title straight after the level-1 title,
  // so it goes there. The cover itself is generated by the paged view from the work's data, so none is written here.
  const parts: SkeletonPart[] = [
    { type: "heading", level: 1, text: t.hints.title, key: "cover" },
    h2(workPartsMessages.declaration, "declaration"), para(t.hints.declaration),
    // No page break after the declaration: "Dijelovi rada" refuses to rewrite a section that holds anything but text.
    // The key words are one block "Ključne riječi: a, b, c": that is the form the structure check and the rehearsal read.
    h2(t.parts.abstractHr, "abstractHr"), para(t.hints.abstractHr), para(`${t.parts.keywordsHr}: ${t.hints.keywordsHr}`),
    ...(asksEnglish(p) ? [h2(t.parts.abstractEn, "abstractEn"), para(t.hints.abstractEn), para(`${t.parts.keywordsEn}: ${t.hints.keywordsEn}`)] : []),
    { type: "pageBreak" },
    // FAK-21: where the rules ask for a table of contents, its heading stands on its own page with nothing under it:
    // that is where the export generates the list from the headings.
    ...(asksContents(p) ? [h2(t.parts.contents, "contents"), { type: "pageBreak" } as const] : []),
  ];
  const chapters = chapterTitles(p);
  const questions = questionsByChapter(chapters, criteria);
  for (const title of chapters) parts.push(h2(title, `chapter:${normal(title)}`), para(t.hints.chapter(title)), ...(questions.get(title) ?? []).map((c) => para(t.hints.criterionQuestion(c))));
  parts.push(h2(t.parts.literature, "literature"), para(t.hints.literature));
  return parts;
}

/** Headings the skeleton would add, for the dialog's list. */
export const skeletonHeadings = (profile: RuleProfile | null, template: SkeletonTemplate = "profile"): string[] =>
  skeletonParts(profile, template).flatMap((part) => (part.type === "heading" ? [part.text] : []));

/** A work is empty when it holds no text, no table, no image: a single blank paragraph. */
export function isEmptyWork(doc: Node): boolean {
  return doc.childCount === 0 || (doc.childCount === 1 && doc.firstChild!.type.name === "paragraph" && doc.firstChild!.content.size === 0);
}

export type SkeletonAvailability = { readonly enabled: true } | { readonly enabled: false; readonly reason: string };

export function newWorkSkeletonAvailability(editor: Editor | null): SkeletonAvailability {
  if (!editor || editor.isDestroyed) return { enabled: true };
  if (!editor.isEditable) return { enabled: false, reason: t.readOnly };
  return isEmptyWork(editor.state.doc) ? { enabled: true } : { enabled: false, reason: t.notEmpty };
}

/**
 * Replaces the empty work with the skeleton in one transaction. Returns the number of parts inserted, or null when the
 * editor refuses: gone, read-only, not empty any more, or a schema without headings. A page break is skipped in a schema
 * that has none, so a v3 work still gets the rest.
 */
export function applyNewWorkSkeleton(editor: Editor | null, profile: RuleProfile | null, template: SkeletonTemplate = "profile", criteria: readonly string[] = []): number | null {
  if (!editor || editor.isDestroyed || !editor.isEditable || !isEmptyWork(editor.state.doc)) return null;
  const { heading, paragraph, pageBreak, table } = editor.schema.nodes;
  if (!heading || !paragraph) return null;
  const nodes = skeletonParts(profile, template, criteria).flatMap((part) => {
    if (part.type === "pageBreak") return pageBreak ? [pageBreak.create({})] : [];
    // A schema without tables gets the rest.
    if (part.type === "table") return table ? [table.create({ title: part.title, rows: part.rows, header: true, stripes: false, landscape: false })] : [];
    if (part.type === "heading") return [heading.create({ level: part.level }, editor.schema.text(part.text))];
    return [paragraph.create(null, editor.schema.text(part.text))];
  });
  // Written by the application from the profile: no kind of origin (ORIG-VRSTA-WEB).
  const tr = asAppChange(editor.state.tr);
  tr.replaceWith(0, tr.doc.content.size, nodes);
  editor.view.dispatch(tr);
  return editor.state.doc.eq(tr.before) ? null : nodes.length;
}

export type StructureSection = { readonly key: string; readonly title: string; readonly present: boolean; readonly byRules: boolean };

/** Every section of the skeleton, in its order: whether the work has it already (by its heading), and whether the rule profile names it. */
export function structureSections(doc: Node, profile: RuleProfile | null): StructureSection[] {
  const have = new Set<string>();
  let anyTitle = false;
  doc.forEach((node) => {
    if (node.type.name !== "heading") return;
    have.add(normal(node.textContent));
    if (node.attrs.level === 1) anyTitle = true;
  });
  const named = new Set((profile?.sections ?? []).map(normal));
  return skeletonParts(profile).flatMap((part) => part.type === "heading"
    ? [{ key: part.key, title: part.text, present: part.key === "cover" ? anyTitle : have.has(normal(part.text)), byRules: named.has(normal(part.text)) }] : []);
}

/** The sections the work lacks. */
export const missingSections = (doc: Node, profile: RuleProfile | null): { key: string; title: string }[] =>
  structureSections(doc, profile).filter((s) => !s.present).map(({ key, title }) => ({ key, title }));

/**
 * ED-OGL-4 (the sample's "Dopuni strukturu"): adds the headings the work lacks, each with its hint, in the skeleton's
 * order and in one transaction. Skips every heading that already exists, never touches a paragraph, so running it
 * twice adds nothing the second time. `selected` limits it to those section keys. Returns the number of headings added,
 * or null when the editor refuses (gone, read-only, no headings in the schema).
 */
export function addMissingStructure(editor: Editor | null, profile: RuleProfile | null, selected?: readonly string[]): number | null {
  if (!editor || editor.isDestroyed || !editor.isEditable) return null;
  const { heading, paragraph } = editor.schema.nodes;
  if (!heading || !paragraph) return null;
  const doc = editor.state.doc;
  const missing = new Set(missingSections(doc, profile).map((m) => m.key));
  const wanted = (key: string) => missing.has(key) && (!selected || selected.includes(key));
  const parts = skeletonParts(profile);
  const headingKeys = parts.flatMap((p) => (p.type === "heading" ? [p] : []));
  const present = (key: string) => !missing.has(key);
  // Where a section goes: before the document's heading that follows it in the skeleton's order, else at the end.
  const positionFor = (key: string): number => {
    const index = headingKeys.findIndex((h) => h.key === key);
    for (const next of headingKeys.slice(index + 1)) {
      if (!present(next.key)) continue;
      let at = -1;
      doc.forEach((node, offset) => { if (at < 0 && node.type.name === "heading" && normal(node.textContent) === normal(next.text)) at = offset; });
      if (at >= 0) return at;
    }
    return doc.content.size;
  };
  const inserts = new Map<number, Node[]>();
  let count = 0;
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i]!;
    if (part.type !== "heading" || !wanted(part.key)) continue;
    const nodes: Node[] = [heading.create({ level: part.level }, editor.schema.text(part.text))];
    for (let j = i + 1; j < parts.length && parts[j]!.type === "paragraph"; j += 1) nodes.push(paragraph.create(null, editor.schema.text((parts[j] as { text: string }).text)));
    const at = positionFor(part.key);
    inserts.set(at, [...(inserts.get(at) ?? []), ...nodes]);
    count += 1;
  }
  if (count === 0) return 0;
  const tr = asAppChange(editor.state.tr);
  for (const [at, nodes] of [...inserts].sort((a, b) => b[0] - a[0])) tr.insert(at, nodes);
  editor.view.dispatch(tr);
  return editor.state.doc.eq(tr.before) ? null : count;
}