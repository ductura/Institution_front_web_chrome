// STE-NAS-1: "continue writing" on /student/nastavi-pisati: the last place in a work and what changed since.
// Pure. The place record is what the Lab editor leaves behind when the student stops writing (the editor does not
// expose it yet; see the PR, "Otvoreno"). Nothing here reads the server or the editor.
export type ResumePlace = {
  /** Block of the document the student was in; the editor opens exactly there. */
  readonly blockId: string;
  /** Character offset inside that block. */
  readonly offset: number;
  /** Word count and number of comments when the student left. */
  readonly leftWords: number;
  readonly leftComments: number;
  /** The same two numbers as they are now; absent until the editor or the server gives them. */
  readonly nowWords?: number;
  readonly nowComments?: number;
};
export type ResumeDelta = { readonly words: number; readonly comments: number };

const BLOCK_ID = /^[A-Za-z0-9_-]{1,64}$/;
const count = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;

/** A stored record is untrusted: anything not exactly this shape is "no place" (never a guess). */
export function parsePlace(raw: unknown): ResumePlace | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.blockId !== "string" || !BLOCK_ID.test(r.blockId)) return null;
  if (!count(r.offset) || !count(r.leftWords) || !count(r.leftComments)) return null;
  if (r.nowWords !== undefined && !count(r.nowWords)) return null;
  if (r.nowComments !== undefined && !count(r.nowComments)) return null;
  return {
    blockId: r.blockId, offset: r.offset, leftWords: r.leftWords, leftComments: r.leftComments,
    ...(r.nowWords === undefined ? {} : { nowWords: r.nowWords }),
    ...(r.nowComments === undefined ? {} : { nowComments: r.nowComments }),
  };
}

/** What changed since the student left; null when the "now" numbers are not known or nothing changed. */
export function resumeDelta(place: ResumePlace): ResumeDelta | null {
  if (place.nowWords === undefined || place.nowComments === undefined) return null;
  const words = place.nowWords - place.leftWords;
  // Comments are only ever counted when new ones arrive; fewer comments than before is not "new".
  const comments = Math.max(0, place.nowComments - place.leftComments);
  return words === 0 && comments === 0 ? null : { words, comments };
}

/** Croatian plural: 1 → one; 2–4 → few (not 12–14); everything else → many. */
export function plural(n: number, one: string, few: string, many: string): string {
  const m100 = n % 100, m10 = n % 10;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

/** "+420 riječi, 2 nova komentara"; a part that did not change is left out. */
export function deltaText(d: ResumeDelta): string {
  const parts: string[] = [];
  if (d.words !== 0) {
    const n = Math.abs(d.words);
    parts.push(`${d.words > 0 ? "+" : "−"}${n} ${plural(n, "riječ", "riječi", "riječi")}`);
  }
  if (d.comments > 0) parts.push(`${d.comments} ${plural(d.comments, "novi komentar", "nova komentara", "novih komentara")}`);
  return parts.join(", ");
}

/** The editor's address for a work, opened at the last place when there is one. `?mjesto=<blockId>.<offset>`. */
export function resumePath(assignmentId: string, place: ResumePlace | null): string {
  const base = `/student/radni-prostor/${assignmentId}`;
  return place === null ? base : `${base}?mjesto=${place.blockId}.${place.offset}`;
}
