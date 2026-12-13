// WEB-KOSTUR-RADA: the full skeleton of a new work from the rule profile: declaration, cover data, summary and abstract,
// key words, chapters and literature. Only headings and bracketed hints go in; nothing leaves the browser.
// Applied to an empty work only, in one transaction, never over text the student wrote.
import type { Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";

import { asAppChange } from "@/components/editor/origin/origin-tracker";

import { workPartsMessages } from "@/components/editor/parts/messages.hr";

import { DEFAULT_PROFILE_ID, profileById, unitById, type RuleProfile } from "../rules/profiles";
import { kindText } from "../rules/rules-model";
import { newWorkSkeletonMessages as t } from "./messages.hr";

export type SkeletonPart =
  | { readonly type: "heading"; readonly level: 1 | 2; readonly text: string; readonly key: string }
  | { readonly type: "paragraph"; readonly text: string }
  | { readonly type: "pageBreak" };

/** Sections of the profile that are not chapters: the skeleton places them itself, or another tool makes them. */
const NOT_CHAPTERS: ReadonlySet<string> = new Set(["naslovnica", "sažetak", "sazetak", "abstract", "ključne riječi", "kljucne rijeci", "literatura", "izjava", "sadržaj", "sadrzaj"]);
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

/** The parts in document order; pure: the same profile gives the same parts. */
export function skeletonParts(profile: RuleProfile | null): SkeletonPart[] {
  const p = profile ?? profileById(DEFAULT_PROFILE_ID);
  const unit = p ? unitById(p.unitId) : null;
  const h2 = (text: string, key: string): SkeletonPart => ({ type: "heading", level: 2, text, key });
  const para = (text: string): SkeletonPart => ({ type: "paragraph", text });
  // "Dijelovi rada" reads the declaration only as the level-2 heading with its own title straight after the level-1 title,
  // so it goes there; the cover data follows it under its own heading.
  const parts: SkeletonPart[] = [
    { type: "heading", level: 1, text: t.hints.title, key: "cover" },
    h2(workPartsMessages.declaration, "declaration"), para(t.hints.declaration),
    h2(t.parts.cover, "cover-data"),
    para(t.hints.institution(unit?.name ?? "Naziv ustanove")),
    para(t.hints.kind(p ? kindText(p) : "Vrsta rada")),
    para(t.hints.author), para(t.hints.mentor), para(t.hints.date),
    { type: "pageBreak" },
    h2(t.parts.abstractHr, "abstractHr"), para(t.hints.abstractHr),
    h2(t.parts.keywordsHr, "keywordsHr"), para(t.hints.keywordsHr),
    h2(t.parts.abstractEn, "abstractEn"), para(t.hints.abstractEn),
    h2(t.parts.keywordsEn, "keywordsEn"), para(t.hints.keywordsEn),
    { type: "pageBreak" },
  ];
  for (const title of chapterTitles(p)) parts.push(h2(title, `chapter:${normal(title)}`), para(t.hints.chapter(title)));
  parts.push(h2(t.parts.literature, "literature"), para(t.hints.literature));
  return parts;
}

/** Headings the skeleton would add, for the dialog's list. */
export const skeletonHeadings = (profile: RuleProfile | null): string[] =>
  skeletonParts(profile).flatMap((part) => (part.type === "heading" ? [part.text] : []));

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
export function applyNewWorkSkeleton(editor: Editor | null, profile: RuleProfile | null): number | null {
  if (!editor || editor.isDestroyed || !editor.isEditable || !isEmptyWork(editor.state.doc)) return null;
  const { heading, paragraph, pageBreak } = editor.schema.nodes;
  if (!heading || !paragraph) return null;
  const nodes = skeletonParts(profile).flatMap((part) => {
    if (part.type === "pageBreak") return pageBreak ? [pageBreak.create({})] : [];
    if (part.type === "heading") return [heading.create({ level: part.level }, editor.schema.text(part.text))];
    return [paragraph.create(null, editor.schema.text(part.text))];
  });
  // Written by the application from the profile: no kind of origin (ORIG-VRSTA-WEB).
  const tr = asAppChange(editor.state.tr);
  tr.replaceWith(0, tr.doc.content.size, nodes);
  editor.view.dispatch(tr);
  return nodes.length;
}
