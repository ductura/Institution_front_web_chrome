// F4-PM2-R15: the plan with changes the server does not hold yet, per document, with the plan it was based on. It
// outlives the panel (the dialog unmounts on close) and, kept in this tab's sessionStorage on every change, a reload:
// reopening shows that plan with the save-failure message instead of the older one from the server. It is shown only
// after the server let this person read the work again, and it is cleared when the session ends (D-118).
import { planFromStore, type DraftPlan } from "./draft-model";

export type UnsavedPlan = { readonly plan: DraftPlan; readonly base: DraftPlan };

const KEY = "ductura.draft-plan-unsaved";
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function sessionStore(): Store | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

let cache: Map<string, UnsavedPlan> | null = null;

function all(): Map<string, UnsavedPlan> {
  if (cache) return cache;
  cache = new Map();
  try {
    const raw = sessionStore()?.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      for (const [id, v] of Object.entries(parsed)) {
        const plan = planFromStore((v as { plan?: unknown } | null)?.plan);
        const base = planFromStore((v as { base?: unknown } | null)?.base);
        if (plan && base) cache.set(id, { plan, base });
      }
    }
  } catch { /* unreadable: nothing kept */ }
  return cache;
}

function persist(map: Map<string, UnsavedPlan>): void {
  try {
    const store = sessionStore();
    if (map.size === 0) store?.removeItem(KEY);
    else store?.setItem(KEY, JSON.stringify(Object.fromEntries(map)));
  } catch { /* storage off or full: the copy in memory stays */ }
}

export const unsavedPlans = {
  get: (documentId: string): UnsavedPlan | undefined => all().get(documentId),
  has: (documentId: string): boolean => all().has(documentId),
  set: (documentId: string, value: UnsavedPlan): void => { const map = all(); map.set(documentId, value); persist(map); },
  delete: (documentId: string): void => { const map = all(); if (map.delete(documentId)) persist(map); },
  clear: (): void => { const map = all(); map.clear(); persist(map); },
};

/** Forgets the copy in memory, as a reloaded page does; the next read comes from sessionStorage. */
export function dropUnsavedMemory(): void {
  cache = null;
}
