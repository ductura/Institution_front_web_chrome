// NF-KOL-SILABUS-WEB: the syllabus of a course as the page draws it. Only what the contract states is kept; a value it
// leaves null is left out of the page, and an answer off the contract is not a syllabus.
export type SyllabusUnit = { title: string; week: number | null; hours: number | null; description: string | null };
export type Syllabus = {
  summary: string | null; outcomes: string[]; units: SyllabusUnit[]; gradingNote: string | null;
  source: "teacher" | "isvu_public"; enteredByRole: "holder" | "teacher" | null; enteredAt: string;
};

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

function unitFrom(raw: unknown): SyllabusUnit | null {
  const u = raw as Record<string, unknown> | null;
  if (u === null || typeof u !== "object") return null;
  const title = str(u.title);
  if (title === null) return null;
  return { title, week: num(u.week), hours: num(u.hours), description: str(u.description) };
}

/** null when the body is not the contract's syllabus (wrong source, missing lists, a unit without a title). */
export function syllabusFrom(raw: unknown): Syllabus | null {
  const s = raw as Record<string, unknown> | null;
  if (s === null || typeof s !== "object") return null;
  if (s.source !== "teacher" && s.source !== "isvu_public") return null;
  if (!Array.isArray(s.outcomes) || !Array.isArray(s.units)) return null;
  const units = s.units.map(unitFrom);
  if (units.some((u) => u === null)) return null;
  const role = s.enteredByRole === "holder" || s.enteredByRole === "teacher" ? s.enteredByRole : null;
  return {
    summary: str(s.summary),
    outcomes: s.outcomes.map(str).filter((o): o is string => o !== null),
    units: units as SyllabusUnit[],
    gradingNote: str(s.gradingNote),
    source: s.source,
    enteredByRole: role,
    enteredAt: typeof s.enteredAt === "string" ? s.enteredAt : "",
  };
}

/** The units in the teacher's order; a unit's week and hours only as the contract gives them. */
export const hoursText = (h: number): string => new Intl.NumberFormat("hr-HR", { maximumFractionDigits: 2 }).format(h);

/** True when the syllabus has nothing to draw (a record whose every field is empty). */
export const isBlank = (s: Syllabus): boolean => s.summary === null && s.outcomes.length === 0 && s.units.length === 0 && s.gradingNote === null;
