// NF-N-OCJENA-WEB: pure model of the teacher's working grade on one work (no network, no storage).
// The grade is the teacher's own and is a working grade, not the official one (the official grade is entered in ISVU).
// Never averages, ranks or groups by grade; the history is in the order of recording.
export const GRADE_VALUES = ["1", "2", "3", "4", "5", "pass", "fail"] as const;
export type GradeValue = (typeof GRADE_VALUES)[number];
export type Points = { readonly value: number; readonly max: number };
export const REASON_MAX = 2000;

export interface GradeEntry {
  readonly id: string;
  readonly grade: GradeValue;
  readonly previousGrade: GradeValue | null;
  readonly reason: string | null;
  readonly published: boolean;
  readonly recordedAt: string;
  readonly points: Points | null;
  readonly previousPoints: Points | null;
}

export interface PutBody { readonly grade: GradeValue; readonly reason: string | null; readonly publish: boolean; readonly points?: Points | null; readonly expectedSubmissionId?: string }
export type Built = { readonly ok: true; readonly body: PutBody } | { readonly ok: false; readonly error: "grade" | "reasonNeeded" | "reasonTooLong" | "points" | "pointsReasonNeeded" };

export const isGradeValue = (v: string): v is GradeValue => (GRADE_VALUES as readonly string[]).includes(v);

/** Empty = none. One decimal at most, a dot or a comma; anything else is refused. */
const parseNumber = (raw: string): number | null => {
  const text = raw.trim().replace(",", ".");
  if (!/^\d{1,4}(\.\d)?$/.test(text)) return null;
  return Number(text);
};

export type PointsInput = { readonly ok: true; readonly points: Points | null } | { readonly ok: false };
export const parsePoints = (value: string, max: string): PointsInput => {
  if (value.trim() === "" && max.trim() === "") return { ok: true, points: null };
  const v = parseNumber(value);
  const m = parseNumber(max);
  if (v === null || m === null || m <= 0 || m > 1000 || v > m) return { ok: false };
  return { ok: true, points: { value: v, max: m } };
};

const samePoints = (a: Points | null, b: Points | null): boolean => (a === null || b === null ? a === b : a.value === b.value && a.max === b.max);

export interface FormState { readonly grade: GradeValue | null; readonly reason: string; readonly publish: boolean; readonly pointsValue: string; readonly pointsMax: string }

/** Whether the body to send changes the grade or the points already recorded. The first entry is no change. */
export const changesEntry = (body: PutBody, current: GradeEntry | null): boolean =>
  current !== null && (current.grade !== body.grade || (body.points !== undefined && !samePoints(current.points, body.points)));

/** A change of the grade or of the points of an existing entry needs a reason; the first entry does not. */
export const buildPut = (form: FormState, current: GradeEntry | null): Built => {
  if (form.grade === null) return { ok: false, error: "grade" };
  const reason = form.reason.trim();
  if (reason.length > REASON_MAX) return { ok: false, error: "reasonTooLong" };
  const pts = parsePoints(form.pointsValue, form.pointsMax);
  if (!pts.ok) return { ok: false, error: "points" };
  const gradeChanged = current !== null && current.grade !== form.grade;
  const pointsChanged = current !== null && current.points !== null && !samePoints(current.points, pts.points);
  if (gradeChanged && reason === "") return { ok: false, error: "reasonNeeded" };
  if (pointsChanged && reason === "") return { ok: false, error: "pointsReasonNeeded" };
  const points = pts.points === null && (current === null || current.points === null) ? undefined : pts.points;
  return { ok: true, body: { grade: form.grade, reason: reason === "" ? null : reason, publish: form.publish, ...(points === undefined ? {} : { points }) } };
};

export const formOf = (current: GradeEntry | null): FormState => ({
  grade: current?.grade ?? null, reason: "", publish: current?.published ?? false,
  pointsValue: current?.points ? String(current.points.value) : "", pointsMax: current?.points ? String(current.points.max) : "",
});

/** Newest first by the time of recording; ties by id. Never by grade. */
export const historyOf = (entries: readonly GradeEntry[]): GradeEntry[] =>
  [...entries].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt) || b.id.localeCompare(a.id));
