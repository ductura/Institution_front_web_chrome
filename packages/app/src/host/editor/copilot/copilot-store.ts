// COP-4.3 (#3688): override + mutedRuleIds + enabled, IndexedDB by workId,
// device only, no network, no work text. Falls back to memory when IndexedDB
// is unavailable (COP-4.13): Copilot then simply does not persist.
import type { ManualOverride } from "./types";
export interface CopilotLocalState { version: 1; override: ManualOverride; mutedRuleIds: string[]; enabled: boolean }
export const EMPTY_COPILOT_STATE: CopilotLocalState = { version: 1, override: {}, mutedRuleIds: [], enabled: true };
const DB = "ductura-copilot"; const STORE = "works";
const memory = new Map<string, CopilotLocalState>();
function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") return resolve(null);
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}
function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  return openDb().then((db) => new Promise<T | null>((resolve) => {
    if (!db) return resolve(null);
    try {
      const req = run(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  }));
}
export function parseCopilotState(raw: unknown): CopilotLocalState {
  if (!raw || typeof raw !== "object") return EMPTY_COPILOT_STATE;
  const r = raw as Partial<CopilotLocalState>;
  if (r.version !== 1) return EMPTY_COPILOT_STATE;
  return { version: 1, override: (r.override && typeof r.override === "object") ? r.override : {},
    mutedRuleIds: Array.isArray(r.mutedRuleIds) ? r.mutedRuleIds.filter((x): x is string => typeof x === "string") : [],
    enabled: r.enabled !== false };
}
export async function loadCopilotState(workId: string): Promise<CopilotLocalState> {
  const raw = await tx("readonly", (s) => s.get(workId));
  if (raw !== null && raw !== undefined) return parseCopilotState(raw);
  return memory.get(workId) ?? EMPTY_COPILOT_STATE;
}
export async function saveCopilotState(workId: string, state: CopilotLocalState): Promise<void> {
  memory.set(workId, state);
  await tx("readwrite", (s) => s.put(state, workId));
}
export async function resetCopilotState(workId: string): Promise<void> {
  memory.delete(workId);
  await tx("readwrite", (s) => s.delete(workId));
}
