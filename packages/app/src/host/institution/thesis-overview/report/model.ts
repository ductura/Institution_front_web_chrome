// NF-A-IZVJESCE-DEKANAT-WEB: the pure rules of the dean's report. The server's answer (institution.thesis-report.get) is
// parsed by hand: a wrong shape is "unavailable", never an empty report, and nothing is added up here: every figure
// shown is the server's own. A cell is a count, "<5" (a small group) or null (withheld); an empty list is "no data".
export const MINIMUM_GROUP = 5;
export const WORK_TYPES = ["bachelor_thesis", "master_thesis", "specialist_thesis", "doctoral_thesis"] as const;
export type WorkType = (typeof WORK_TYPES)[number];
export const STAGES = ["none", "submitted_to_office", "defense_scheduled", "defended"] as const;
export type Stage = (typeof STAGES)[number];

export type Cell = { readonly kind: "count"; readonly n: number } | { readonly kind: "small" } | { readonly kind: "withheld" };
export type YearRow = { readonly academicYear: string; readonly works: Cell; readonly submitted: Cell; readonly defended: Cell; readonly courses: Cell; readonly activeAssignments: Cell };
export type TypeRow = { readonly workType: WorkType; readonly works: Cell; readonly submitted: Cell; readonly defended: Cell };
export type StageRow = { readonly stage: Stage; readonly works: Cell };
export type TermRow = { readonly name: string; readonly startsOn: string; readonly works: Cell; readonly defended: Cell };
export type Report = {
  readonly minimumGroup: number;
  readonly academicYears: readonly YearRow[];
  readonly workTypes: readonly TypeRow[];
  readonly stages: readonly StageRow[];
  readonly examTerms: readonly TermRow[];
};

export const YEAR_PATTERN = /^[0-9]{4}\/[0-9]{4}$/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === "string" && (list as readonly string[]).includes(v);

/** The contract's cell: an integer of at least 5, the string "<5", or null. Anything else is not a cell. */
export function parseCell(v: unknown): Cell | null {
  if (v === null) return { kind: "withheld" };
  if (v === "<5") return { kind: "small" };
  return typeof v === "number" && Number.isInteger(v) && v >= MINIMUM_GROUP && v <= 2147483647 ? { kind: "count", n: v } : null;
}

function list<T>(v: unknown, max: number, row: (item: unknown) => T | null): T[] | null {
  if (!Array.isArray(v) || v.length > max) return null;
  const out: T[] = [];
  for (const item of v) {
    const parsed = row(item);
    if (parsed === null) return null;
    out.push(parsed);
  }
  return out;
}

/** Reads the named cells of an object; null when any is not a cell. */
function cells<K extends string>(o: Record<string, unknown>, keys: readonly K[]): Record<K, Cell> | null {
  const out = {} as Record<K, Cell>;
  for (const key of keys) {
    const cell = parseCell(o[key]);
    if (cell === null) return null;
    out[key] = cell;
  }
  return out;
}

export function parseReport(body: unknown): Report | null {
  if (!isObj(body) || body.minimumGroup !== MINIMUM_GROUP) return null;
  const academicYears = list(body.academicYears, 200, (v): YearRow | null => {
    if (!isObj(v) || typeof v.academicYear !== "string" || !YEAR_PATTERN.test(v.academicYear)) return null;
    const c = cells(v, ["works", "submitted", "defended", "courses", "activeAssignments"] as const);
    return c === null ? null : { academicYear: v.academicYear, ...c };
  });
  const workTypes = list(body.workTypes, 4, (v): TypeRow | null => {
    if (!isObj(v) || !oneOf(WORK_TYPES, v.workType)) return null;
    const c = cells(v, ["works", "submitted", "defended"] as const);
    return c === null ? null : { workType: v.workType, ...c };
  });
  const stages = list(body.stages, 4, (v): StageRow | null => {
    if (!isObj(v) || !oneOf(STAGES, v.stage)) return null;
    const c = cells(v, ["works"] as const);
    return c === null ? null : { stage: v.stage, ...c };
  });
  const examTerms = list(body.examTerms, 500, (v): TermRow | null => {
    if (!isObj(v) || typeof v.name !== "string" || v.name.length < 1 || v.name.length > 120) return null;
    if (typeof v.startsOn !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v.startsOn)) return null;
    const c = cells(v, ["works", "defended"] as const);
    return c === null ? null : { name: v.name, startsOn: v.startsOn, ...c };
  });
  if (academicYears === null || workTypes === null || stages === null || examTerms === null) return null;
  return { minimumGroup: MINIMUM_GROUP, academicYears, workTypes, stages, examTerms };
}

/** True when the server sent no row at all: "no data", not an error. */
export const isEmptyReport = (r: Report) => r.academicYears.length + r.workTypes.length + r.stages.length + r.examTerms.length === 0;

/** The filter's value: an academic year of the contract's form, or "" for all years; anything else is no filter. */
export const asYearFilter = (value: string): string => (YEAR_PATTERN.test(value) ? value : "");

/** The query of both reads: the same filter, so the table and the file are the same protected set. */
export const queryOf = (year: string): { academicYear?: string } => (year === "" ? {} : { academicYear: year });

/** The text of one cell: the count, "<5" or "x" (withheld), as the legend says. */
export function cellText(cell: Cell, text: { readonly small: string; readonly withheld: string }, locale = "hr-HR"): string {
  return cell.kind === "count" ? cell.n.toLocaleString(locale) : cell.kind === "small" ? text.small : text.withheld;
}

/** The years offered by the filter: the ones of the unfiltered answer, newest first. */
export const yearOptions = (r: Report): string[] => r.academicYears.map((y) => y.academicYear).sort().reverse();
