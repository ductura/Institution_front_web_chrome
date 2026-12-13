// P1 (margina): the pure model of what opens from a paragraph of a submitted work: notes of the teacher, the
// comment threads pinned to the same paragraph, and the anchors both stand on. No DOM and no network here.
// An anchor is the paragraph id, the version, the character range and the exact quote: a note is never attached
// "by the first occurrence of a phrase" (README of the package, "Granice prijenosa").

export type NoteType = "personal" | "question" | "feedback";
export const NOTE_TYPES: readonly NoteType[] = ["personal", "feedback", "question"];
/** The longest note text the dialog takes, as in the package. */
export const NOTE_MAX = 3200;

export type Anchor = { readonly block: string; readonly version: number; readonly start: number; readonly end: number; readonly quote: string };

/** The teacher's own note. `id` is the server's id (a string); a draft has none. */
export type MarginNote = Anchor & { readonly id: string; readonly type: NoteType; readonly text: string };
export type NoteDraft = Anchor & { readonly id: string | null; readonly type: NoteType; readonly text: string };

/** A comment thread of the existing conversation, as the margin needs it. The shell maps its own thread to this. */
export type MarginComment = Anchor & {
  readonly id: string;
  readonly resolved: boolean;
  readonly body: string;
  readonly replies?: readonly { readonly role: "student" | "teacher"; readonly text: string }[];
  /** Further places of the same thread (a thread can stand on more than one place). */
  readonly places?: readonly Anchor[];
  /** Where the full conversation opens; absent: no link is drawn. */
  readonly href?: string;
};

/** A paragraph of the submitted text. `position` counts from 1 inside the whole work. */
export type MarginBlock = { readonly id: string; readonly text: string; readonly chapter: string; readonly position: number; readonly section?: number };

export type SaveResult = { readonly ok: true; readonly note?: MarginNote } | { readonly ok: false };

const clean = (value: string): string => value.trim();

export function textOfBlock(blocks: readonly MarginBlock[], id: string): string {
  return blocks.find((b) => b.id === id)?.text ?? "";
}

/** True when the anchor still names exactly its quote inside the paragraph. */
export function validAnchor(a: Anchor | null | undefined, blocks: readonly MarginBlock[]): a is Anchor {
  if (!a) return false;
  const text = textOfBlock(blocks, a.block);
  return text !== "" && Number.isInteger(a.start) && Number.isInteger(a.end) && a.start >= 0 && a.end > a.start && a.end <= text.length
    && text.slice(a.start, a.end) === a.quote;
}

/** The anchor of a range inside one paragraph; null when the range is empty, blank or outside the text. */
export function quoted(blocks: readonly MarginBlock[], block: string, version: number, start: number, end: number): Anchor | null {
  const text = textOfBlock(blocks, block);
  if (text === "" || !Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > text.length || start >= end) return null;
  const quote = text.slice(start, end);
  return quote.trim() === "" ? null : { block, version, start, end, quote };
}

/** The whole paragraph as an anchor (the pin of an empty paragraph opens the note dialog on it). */
export const wholeParagraph = (blocks: readonly MarginBlock[], block: string, version: number): Anchor | null =>
  quoted(blocks, block, version, 0, textOfBlock(blocks, block).length);

/** Every anchor of a thread: its own place first, then the further ones. */
export const placesOf = (c: MarginComment): readonly Anchor[] => [c, ...(c.places ?? [])];

/** Open threads that stand on a valid place inside the paragraph. */
export function commentsAt(comments: readonly MarginComment[], blocks: readonly MarginBlock[], block: string, version: number): readonly MarginComment[] {
  return comments.filter((c) => !c.resolved && c.version === version && placesOf(c).some((a) => a.block === block && validAnchor(a, blocks)));
}

export const notesAt = (notes: readonly MarginNote[], block: string, version: number): readonly MarginNote[] =>
  notes.filter((n) => n.block === block && n.version === version);

/** What the pin of a paragraph shows: its icon, its count and its state. */
export type PinState = { readonly kind: "empty" | "voice" | "note"; readonly count: number };
export function pinOf(noteCount: number, voiceCount: number): PinState {
  return { kind: noteCount > 0 ? "note" : voiceCount > 0 ? "voice" : "empty", count: noteCount + voiceCount };
}

export type Segment = { readonly text: string; readonly kind: "plain" | "hit" | NoteType; readonly noteId?: string };

/**
 * The paragraph cut into runs: where a note stands the run carries its type and id; the run of `focus` (the place
 * the reader was sent to) is a hit. Overlapping notes: the first one wins, as in the package.
 */
export function segmentsOf(text: string, notes: readonly MarginNote[], blocks: readonly MarginBlock[], focus: Anchor | null): readonly Segment[] {
  const marked = notes.filter((n) => validAnchor(n, blocks));
  const hit = focus && validAnchor(focus, blocks) ? focus : null;
  const ranges = [...marked, ...(hit ? [hit] : [])];
  const points = [...new Set([0, text.length, ...ranges.flatMap((r) => [r.start, r.end])])].sort((a, b) => a - b);
  const out: Segment[] = [];
  for (let i = 1; i < points.length; i += 1) {
    const from = points[i - 1] ?? 0;
    const to = points[i] ?? 0;
    const part = text.slice(from, to);
    if (part === "") continue;
    const inRange = (r: Anchor): boolean => r.start <= from && to <= r.end;
    if (hit && inRange(hit)) { out.push({ text: part, kind: "hit" }); continue; }
    const note = marked.find(inRange);
    out.push(note ? { text: part, kind: note.type, noteId: note.id } : { text: part, kind: "plain" });
  }
  return out;
}

/**
 * What the student may be shown of the teacher's notes: only questions and feedback that still stand on their
 * quote and have text. A private note is never part of it, whatever its text (the package's `publicPreview`).
 */
export function studentVisible(notes: readonly MarginNote[], version: number, blocks: readonly MarginBlock[]): readonly MarginNote[] {
  return notes.filter((n) => n.version === version && (n.type === "question" || n.type === "feedback") && validAnchor(n, blocks) && clean(n.text) !== "");
}

/** The paragraphs offered in "Odaberi odlomak": those of the open chapter first. */
export function pickOrder(blocks: readonly MarginBlock[], activeSection: number | undefined): readonly MarginBlock[] {
  const filled = blocks.filter((b) => b.text.trim() !== "");
  if (activeSection === undefined) return filled;
  return [...filled.filter((b) => b.section === activeSection), ...filled.filter((b) => b.section !== activeSection)];
}

/** A draft that can be saved: text, a valid anchor, within the limit. */
export const savable = (draft: { readonly text: string }, anchor: Anchor | null, blocks: readonly MarginBlock[]): boolean =>
  clean(draft.text) !== "" && draft.text.length <= NOTE_MAX && validAnchor(anchor, blocks);

export const trimmed = clean;
