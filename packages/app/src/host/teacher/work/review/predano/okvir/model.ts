// P0 (okvir): the pure model of the submitted-work shell. Chapters of a submitted text, the teacher's own reading
// marks and the place to resume. No network here: the reading state lives only in this browser until the server
// has a route for it (see the report: "stanje čitanja"). Nothing from this file ever goes into the student's response.

export type TextBlockLike = { readonly id: string; readonly heading: boolean; readonly text: string };
export type OutlineLike = { readonly id: string; readonly level: 1 | 2 | 3; readonly text: string };

export type Paragraph = { readonly id: string; readonly text: string; readonly words: number };
export type Chapter = {
  readonly id: string;
  readonly index: number;
  readonly title: string;
  /** Subheadings inside the chapter, shown in the contents under it. */
  readonly sub: readonly { readonly id: string; readonly title: string }[];
  readonly paragraphs: readonly Paragraph[];
  readonly words: number;
};

export const wordCount = (text: string): number => (text.trim() === "" ? 0 : text.trim().split(/\s+/u).length);

/**
 * Chapters of a work: every level-1 heading starts one. Text before the first heading becomes a lead chapter titled
 * by the caller. A work with no level-1 heading but other headings starts chapters at the first heading level found.
 */
export function chaptersOf(blocks: readonly TextBlockLike[], outline: readonly OutlineLike[], leadTitle: string): readonly Chapter[] {
  const top = outline.reduce<number>((least, h) => Math.min(least, h.level), 3);
  const levels = new Map(outline.map((h) => [h.id, h.level]));
  type Draft = { id: string; title: string; sub: { id: string; title: string }[]; paragraphs: Paragraph[] };
  const drafts: Draft[] = [];
  let open: Draft | null = null;
  for (const block of blocks) {
    const level = levels.get(block.id);
    if (block.heading && level !== undefined && level === top) {
      open = { id: block.id, title: block.text.trim(), sub: [], paragraphs: [] };
      drafts.push(open);
      continue;
    }
    if (block.heading && level !== undefined) {
      if (open === null) { open = { id: `lead:${block.id}`, title: leadTitle, sub: [], paragraphs: [] }; drafts.push(open); }
      open.sub.push({ id: block.id, title: block.text.trim() });
      open.paragraphs.push({ id: block.id, text: block.text.trim(), words: 0 });
      continue;
    }
    if (block.text.trim() === "") continue;
    if (open === null) { open = { id: "lead", title: leadTitle, sub: [], paragraphs: [] }; drafts.push(open); }
    open.paragraphs.push({ id: block.id, text: block.text, words: wordCount(block.text) });
  }
  return drafts.map((d, index) => ({
    ...d, index,
    words: d.paragraphs.reduce((sum, p) => sum + p.words, 0),
  }));
}

export const totalWords = (chapters: readonly Chapter[]): number => chapters.reduce((sum, c) => sum + c.words, 0);

/** The chapter that holds a paragraph, or -1. */
export const chapterOfParagraph = (chapters: readonly Chapter[], paragraphId: string): number =>
  chapters.findIndex((c) => c.id === paragraphId || c.paragraphs.some((p) => p.id === paragraphId));

/** What the teacher has read of one submitted version. `at` is the paragraph to resume from. */
export type Reading = { readonly read: readonly string[]; readonly at: string | null };
export const EMPTY_READING: Reading = { read: [], at: null };

/** Marks as read (or clears) one chapter. Returns a new value; the order of marks is the order of chapters. */
export function toggleRead(reading: Reading, chapters: readonly Chapter[], chapterId: string): Reading {
  const next = new Set(reading.read);
  if (next.has(chapterId)) next.delete(chapterId); else next.add(chapterId);
  return { ...reading, read: chapters.filter((c) => next.has(c.id)).map((c) => c.id) };
}

/** The bookmark: one paragraph. Setting the same paragraph again clears it. */
export const placeBookmark = (reading: Reading, paragraphId: string): Reading =>
  ({ ...reading, at: reading.at === paragraphId ? null : paragraphId });

/** Only ids that still exist in the version are kept: a changed version never points into the void. */
export function keepKnown(reading: Reading, chapters: readonly Chapter[]): Reading {
  const known = new Set(chapters.map((c) => c.id));
  const paragraphs = new Set(chapters.flatMap((c) => c.paragraphs.map((p) => p.id)));
  return {
    read: reading.read.filter((id) => known.has(id)),
    at: reading.at !== null && paragraphs.has(reading.at) ? reading.at : null,
  };
}

/** The first chapter not yet read, or the last one when all are read. */
export function nextUnread(chapters: readonly Chapter[], reading: Reading): number {
  const index = chapters.findIndex((c) => !reading.read.includes(c.id));
  return index === -1 ? Math.max(0, chapters.length - 1) : index;
}

// --- device-local storage of the teacher's reading state -------------------------------------------------------

export const readingKey = (documentId: string, version: number | null): string => `ductura.predano.citanje.${documentId}.${version ?? "x"}`;

export type Store = Pick<Storage, "getItem" | "setItem">;

export function loadReading(store: Store | null, key: string): Reading {
  if (store === null) return EMPTY_READING;
  try {
    const raw: unknown = JSON.parse(store.getItem(key) ?? "null");
    if (typeof raw !== "object" || raw === null) return EMPTY_READING;
    const { read, at } = raw as { read?: unknown; at?: unknown };
    return {
      read: Array.isArray(read) ? read.filter((v): v is string => typeof v === "string") : [],
      at: typeof at === "string" ? at : null,
    };
  } catch { return EMPTY_READING; }
}

export function saveReading(store: Store | null, key: string, reading: Reading): void {
  if (store === null) return;
  try { store.setItem(key, JSON.stringify(reading)); } catch { /* storage full or blocked: the mark lasts until the page closes */ }
}
