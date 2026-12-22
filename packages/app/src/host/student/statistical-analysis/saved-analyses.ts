/**
 * STE-STA-2: saved analyses and running one again, as logic over what the analysis page already builds (the look is
 * Design Studio's). A saved analysis is only its setup: which analysis, which version, which columns were chosen and
 * the names and kinds of the set's columns. No row, no value and no result is ever kept, so the page's promise that
 * the data are not saved stays true; to run it again the student loads the set again and the setup is put back on it.
 *
 * The list is the person's own note: its key is under ANALYSES_KEY_PREFIX, which src/client/device-forget.ts puts
 * aside at sign-out with the other personal notes. Nothing of it goes to the server; a blocked or broken store reads
 * as "nothing kept".
 */
import type { AnalysisCatalogue } from "../../analysis/api/read";
import type { AnalysisRequest } from "../../analysis/api/run";
import { buildRequest, type Built, type Dataset } from "../../analysis/choose/build-request";

export const ANALYSES_KEY_PREFIX = "ductura.analyses.v1:";
const LIST_KEY = `${ANALYSES_KEY_PREFIX}saved`;
/** The newest this many are kept; an older one drops off when a new one is saved. */
export const MAX_SAVED = 30;

type Column = AnalysisRequest["columns"][number];
export type SavedAnalysis = {
  readonly id: string;
  readonly analysisId: AnalysisRequest["analysisId"];
  readonly analysisVersion: string;
  readonly variables: readonly string[];
  readonly columns: readonly Column[];
  readonly savedAt: string;
};

type Store = Pick<Storage, "getItem" | "setItem">;
const local = (): Store | null => { try { return globalThis.localStorage ?? null; } catch { return null; } };
const newId = (): string => globalThis.crypto.randomUUID();

/** The setup of a request, without its rows: what is kept of an analysis. */
export function toSaved(request: AnalysisRequest, now: Date, id: string = newId()): SavedAnalysis {
  return {
    id,
    analysisId: request.analysisId,
    analysisVersion: request.analysisVersion,
    variables: [...request.variables],
    columns: request.columns.map(({ name, kind }) => ({ name, kind })),
    savedAt: now.toISOString(),
  };
}

const isText = (v: unknown): v is string => typeof v === "string" && v !== "";
function isSaved(v: unknown): v is SavedAnalysis {
  if (typeof v !== "object" || v === null) return false;
  const s = v as Record<string, unknown>;
  return isText(s.id) && isText(s.analysisId) && isText(s.analysisVersion) && isText(s.savedAt)
    && !Number.isNaN(Date.parse(s.savedAt))
    && Array.isArray(s.variables) && s.variables.length > 0 && s.variables.every(isText)
    && Array.isArray(s.columns) && s.columns.length > 0
    && s.columns.every((c: unknown) => typeof c === "object" && c !== null && isText((c as Column).name) && isText((c as Column).kind));
}

/** The kept list, newest first; anything that is not a saved setup is left out, and a broken list reads as empty. */
export function readSaved(store: Store | null = local()): SavedAnalysis[] {
  try {
    const raw = store?.getItem(LIST_KEY);
    if (raw === null || raw === undefined) return [];
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    // Copied field by field, so nothing else a store may hold (a row, a value) is read back.
    return value.filter(isSaved).slice(0, MAX_SAVED).map((s) => ({
      id: s.id, analysisId: s.analysisId, analysisVersion: s.analysisVersion, variables: [...s.variables],
      columns: s.columns.map(({ name, kind }) => ({ name, kind })), savedAt: s.savedAt,
    }));
  } catch {
    return [];
  }
}

export function writeSaved(list: readonly SavedAnalysis[], store: Store | null = local()): void {
  try { store?.setItem(LIST_KEY, JSON.stringify(list.slice(0, MAX_SAVED))); } catch { /* kept for this visit only */ }
}

const sameSetup = (a: SavedAnalysis, b: SavedAnalysis): boolean =>
  a.analysisId === b.analysisId && JSON.stringify(a.variables) === JSON.stringify(b.variables)
  && JSON.stringify(a.columns) === JSON.stringify(b.columns);

/** Puts the analysis first; the same setup saved before is replaced, not kept twice. */
export function withSaved(list: readonly SavedAnalysis[], saved: SavedAnalysis): SavedAnalysis[] {
  return [saved, ...list.filter((s) => !sameSetup(s, saved))].slice(0, MAX_SAVED);
}

export function withoutSaved(list: readonly SavedAnalysis[], id: string): SavedAnalysis[] {
  return list.filter((s) => s.id !== id);
}

export type Rerun =
  | { ok: true; request: AnalysisRequest; versionChanged: boolean }
  | { ok: false; reason: "missingColumns"; names: string[] }
  | { ok: false; reason: "kindChanged"; names: string[] }
  | Extract<Built, { ok: false }>;

/**
 * Puts a saved setup back on a set the student loaded again and builds the request through the page's own check
 * (buildRequest). A chosen column the set no longer has, or one whose kind changed, is named, never guessed. When the
 * catalogue now has another version of the analysis, it runs with the catalogue's and says so.
 */
export function rerun(saved: SavedAnalysis, dataset: Dataset, catalogue: AnalysisCatalogue): Rerun {
  const missing = saved.variables.filter((name) => !dataset.columns.some((c) => c.name === name));
  if (missing.length > 0) return { ok: false, reason: "missingColumns", names: missing };
  const changed = saved.variables.filter((name) => {
    const before = saved.columns.find((c) => c.name === name)?.kind;
    return before !== undefined && dataset.columns.find((c) => c.name === name)?.kind !== before;
  });
  if (changed.length > 0) return { ok: false, reason: "kindChanged", names: changed };
  const built = buildRequest(dataset, { analysisId: saved.analysisId, variables: saved.variables }, catalogue);
  if (!built.ok) return built;
  return { ok: true, request: built.request, versionChanged: built.request.analysisVersion !== saved.analysisVersion };
}
