import { CITATION_STYLES } from "../work-template/model";
import { createApi, type ApiOptions, type ApiResult } from "@/client/api";

import { settleWrite } from "../../shared/actions/write-outcome";

const CATALOGUE = "settings.catalogue.get";
const VALUES = "settings.values.get";
const SAVE = "settings.values.put";

/** The level the administrator edits: what a user starts with, and may lock (the personal level stays the user's own). */
const LEVEL = "institution" as const;

type Catalogue = Extract<ApiResult<typeof CATALOGUE>, { ok: true }>["body"];
type CatalogueKey = Catalogue["keys"][number];
type LevelValues = Extract<ApiResult<typeof VALUES>, { ok: true }>["body"];
export type DefaultValue = NonNullable<LevelValues["values"][number]["value"]>;

/**
 * How many users hold their own value for a key (a number, never names). The settings contract in the client
 * extract has no such count yet (POST-SRV-USTANOVA-ZADANO), so it is "unavailable" and never shown as 0.
 */
export type OwnCount = { kind: "unavailable" } | { kind: "known"; users: number };

export type UserDefaultRow = {
  key: string;
  kind: CatalogueKey["kind"];
  group: string | null;
  builtIn: CatalogueKey["default"];
  /** The administrator's start value, or null while the built-in one holds. */
  value: DefaultValue | null;
  locked: boolean;
  options: readonly string[] | null;
  min: number | null;
  max: number | null;
  /** The range the institution already set on this row; saving sends it back unchanged, never clears it. */
  range: { min: number | null; max: number | null };
  ownValues: OwnCount;
};

/** A key the faculty sets for itself (no personal level): what holds now, and whether a higher level has locked it. */
export type FacultyRow = UserDefaultRow & { effective: DefaultValue; inherited: DefaultValue; lockedAbove: boolean };

export type UserDefaultsRead = { kind: "ready"; rows: readonly UserDefaultRow[]; faculty: readonly FacultyRow[] } | { kind: "denied" | "unavailable" };

const none = { params: undefined, body: undefined } as const;
const isLocked = (bound: unknown): boolean => typeof bound === "object" && bound !== null && "locked" in bound;
const rangeOf = (bound: unknown): UserDefaultRow["range"] => {
  const b = (typeof bound === "object" && bound !== null ? bound : {}) as { min?: number; max?: number };
  return { min: b.min ?? null, max: b.max ?? null };
};

/** Only keys a user can set for themselves have a start value to choose. */
export const isPersonalKey = (entry: CatalogueKey): boolean => entry.levels.includes("personal") && entry.levels.includes(LEVEL);

/** The faculty's own keys this screen edits; the server's checks and the editor read them from this same level. */
export const FACULTY_KEYS = ["citation.style", "lekta.profile"] as const;

export const readOnlyDefault = (row: UserDefaultRow, value: unknown) => row.key === "citation.style" &&
  (!CITATION_STYLES.some((id) => id === value) || !row.options?.some((option) => option === value));

function rowFrom(entry: CatalogueKey, level: LevelValues): UserDefaultRow {
  const row = level.values.find((v) => v.key === entry.key);
  return {
    key: entry.key,
    kind: entry.kind,
    group: entry.group ?? null,
    builtIn: entry.default,
    value: row?.value ?? null,
    locked: row !== undefined && isLocked(row.bound),
    options: entry.values?.filter((value) => entry.key !== "citation.style" || CITATION_STYLES.some((id) => id === value)) ?? null,
    min: entry.min ?? null,
    max: entry.max ?? null,
    range: rangeOf(row?.bound),
    ownValues: { kind: "unavailable" },
  };
}

export const buildRows = (catalogue: Catalogue, level: LevelValues): UserDefaultRow[] =>
  catalogue.keys.filter(isPersonalKey).map((entry) => rowFrom(entry, level));

/** In the order of FACULTY_KEYS; a key the catalogue does not have at this level is left out, never invented. */
export function buildFacultyRows(catalogue: Catalogue, level: LevelValues): FacultyRow[] {
  return FACULTY_KEYS.flatMap((key) => {
    const entry = catalogue.keys.find((k) => k.key === key && k.levels.includes(LEVEL));
    if (entry === undefined) return [];
    const row = rowFrom(entry, level);
    const above = level.inherited.find((v) => v.key === key);
    const inherited = above?.value ?? entry.default;
    return [{ ...row, effective: row.value ?? inherited, inherited, lockedAbove: isLocked(above?.bound) }];
  });
}

/** One read of the catalogue and the institution level. A level the server refuses (404) is "denied", never an empty list. */
export async function readUserDefaults(options?: ApiOptions): Promise<UserDefaultsRead> {
  try {
    const call = createApi(options);
    const [catalogue, level] = await Promise.all([call(CATALOGUE, { ...none, query: undefined }), call(VALUES, { ...none, query: { level: LEVEL } })]);
    if (!level.ok && (level.status === 401 || level.status === 403 || level.status === 404)) return { kind: "denied" };
    if (!catalogue.ok || !level.ok || level.body.level !== LEVEL) return { kind: "unavailable" };
    return { kind: "ready", rows: buildRows(catalogue.body, level.body), faculty: buildFacultyRows(catalogue.body, level.body) };
  } catch {
    return { kind: "unavailable" };
  }
}

/** The confirmed value stands on the page at once, so a failed read afterwards never brings the old one back. */
export function withSavedDefault(before: UserDefaultsRead | null, key: string, value: DefaultValue | null, locked: boolean): UserDefaultsRead | null {
  if (before?.kind !== "ready") return before;
  return {
    kind: "ready",
    rows: before.rows.map((row) => (row.key === key ? { ...row, value, locked } : row)),
    faculty: before.faculty.map((row) => (row.key === key ? { ...row, value, locked, effective: value ?? row.inherited } : row)),
  };
}

/** What the page shows after reading again: a read that failed keeps what was shown, a refusal replaces it. */
export const readAgain = (before: UserDefaultsRead | null, after: UserDefaultsRead): UserDefaultsRead =>
  before?.kind === "ready" && after.kind === "unavailable" ? before : after;

/** The check before sending; the server checks again. */
export function checkDefault(row: UserDefaultRow, value: DefaultValue | null): boolean {
  if (value === null) return true;
  if (readOnlyDefault(row, value)) return false;
  if (row.kind === "boolean") return typeof value === "boolean";
  if (row.kind === "enum") return typeof value === "string" && (row.options?.includes(value) ?? false);
  return typeof value === "number" && Number.isInteger(value) && (row.min === null || value >= row.min) && (row.max === null || value <= row.max);
}

/** "unconfirmed": the request left and no readable answer came back, so the server may have saved the value or not. */
export type SaveDefaultResult = { kind: "saved"; changed: boolean } | { kind: "invalid" | "denied" | "bound" | "unconfirmed" | "unavailable" };

/** Sets the start value and the lock of one key. `value` null with no lock removes the row, so the built-in value holds again. */
export async function saveUserDefault(row: UserDefaultRow, value: DefaultValue | null, locked: boolean, options?: ApiOptions): Promise<SaveDefaultResult> {
  if (!checkDefault(row, value) || (locked && value === null)) return { kind: "invalid" };
  const outcome = await settleWrite(() => createApi(options)(SAVE, { params: undefined, query: undefined, body: { level: LEVEL, course: null, key: row.key, value, locked, min: row.range.min, max: row.range.max } }));
  if (outcome.kind === "done") return { kind: "saved", changed: outcome.result.body.changed };
  if (outcome.kind === "unconfirmed") return outcome;
  if (outcome.status === 404) return { kind: "denied" };
  if (outcome.status === 409) return { kind: "bound" };
  // 403 here is the mutation guard (origin), not a refusal of the level: shown as "unavailable", like the operator page.
  return { kind: outcome.status === 422 ? "invalid" : "unavailable" };
}

/** Whether the row differs from what is stored, so a save with nothing to say is not sent. */
export const isChanged = (row: UserDefaultRow, value: DefaultValue | null, locked: boolean): boolean => row.value !== value || row.locked !== locked;

/** Arrow keys, Home and End move between rows of the list; anything else leaves focus alone (null). */
export function nextRowIndex(key: string, current: number, count: number): number | null {
  if (count <= 0) return null;
  if (key === "ArrowDown") return Math.min(current + 1, count - 1);
  if (key === "ArrowUp") return Math.max(current - 1, 0);
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return null;
}

/** The accessible state of the lock switch and the count, without names: said in words, not by colour. */
export function rowAria(row: UserDefaultRow, say: { locked: string; open: string; countUnknown: string; count: (n: number) => string }) {
  return {
    lockState: row.locked ? say.locked : say.open,
    ownValues: row.ownValues.kind === "known" ? say.count(row.ownValues.users) : say.countUnknown,
    "aria-checked": row.locked,
  } as const;
}
