// WEB-2128: "Brzi skok" (plus.js): the search box over the structure and the
// chips that cycle through places in the work.
import { assistHr as t } from "./messages.hr";
import { norm, type AssistChapter } from "./blocks";

export type JumpKind = "hole" | "comment" | "plain" | "figure" | "obs";
export type JumpPlace = { readonly chapterId: string };
export type JumpChip = { readonly kind: JumpKind; readonly label: string; readonly places: readonly JumpPlace[] };

/** What the search needs of a heading: the left panel's rows have it as well as the help's chapters. */
export type HeadingLike = Pick<AssistChapter, "id" | "title" | "parentId"> & { readonly number?: string };

/** A subheading keeps its parent in the outline, but only real matches can be
 * selected with Enter. Compare whole chapter numbers so 2.1 skips 2.10. */
export function filterHeadings<C extends HeadingLike>(chapters: readonly C[], query: string, mode: "withParents" | "matches" = "withParents"): C[] {
  const q = norm(query).trim().replace(/\s+/gu, " ");
  if (q === "") return [...chapters];
  const numbered = /^(\d+(?:\.\d+)*)\.?(?: (.*))?$/u.exec(q);
  const byTitle: C[] = [];
  const byIndex: C[] = [];
  for (const chapter of chapters) {
    const title = norm(chapter.title).replace(/\s+/gu, " ");
    const byNumber = numbered && numbered[1] === chapter.number?.replace(/\.$/u, "")
      && title.includes(numbered[2] ?? "");
    if (byNumber) byIndex.push(chapter);
    else if (title.includes(q)) byTitle.push(chapter);
  }
  // An exact structural number wins over digits in a title. Years remain searchable.
  const hits = byIndex.length ? byIndex : byTitle;
  if (mode === "matches") return hits;
  const visible = new Set(hits.flatMap((c) => c.parentId === null ? [c.id] : [c.id, c.parentId]));
  return chapters.filter((c) => visible.has(c.id));
}

/** Chips with a count; a kind without places is left out (a kind the editor cannot count is not offered). */
export function chipsOf(places: Readonly<Partial<Record<JumpKind, readonly JumpPlace[]>>>): JumpChip[] {
  const labels: Record<JumpKind, (n: number) => string> = { hole: t.jump.hole, comment: t.jump.comment, plain: t.jump.plain, figure: t.jump.figure, obs: t.jump.obs };
  return (Object.keys(labels) as JumpKind[]).flatMap((kind) => {
    const list = places[kind] ?? [];
    return list.length === 0 ? [] : [{ kind, label: labels[kind](list.length), places: list }];
  });
}

/** The next place after `cursor`, wrapping round; null when there is none. */
export function nextPlace(places: readonly JumpPlace[], cursor: number): { place: JumpPlace; cursor: number } | null {
  if (places.length === 0) return null;
  const at = (cursor + 1) % places.length;
  return { place: places[at]!, cursor: at };
}
