// F4-PM2-R15: the plan with changes the server does not hold yet, per document, with the plan it was based on. It
// outlives the panel (the dialog unmounts on close) and, kept in this tab's sessionStorage on every change, a reload:
// reopening shows that plan with the save-failure message instead of the older one from the server. It is shown only
// after the server let this person read the work again, and it is cleared when the session ends (D-118). It is also
// kept with the session it was written under and read only while that session is the browser's current one, so a
// sign-out that never reached a mounted panel (dialog closed) still leaves nothing for the next person in this tab;
// every confirmed sign-out also removes the key (src/client/tab-data.ts).
import { DRAFT_PLAN_UNSAVED_KEY } from "@/client/tab-data";
import { browserMarkStore, currentSession, hasEnded, type MarkStore, type SessionMark } from "@/client/session-marks";

import { planFromStore } from "./draft-model";
import { planVersions } from "./plan-api";
import type { PlanIntent } from "./plan-sync";

export type UnsavedPlan = PlanIntent;

const KEY = DRAFT_PLAN_UNSAVED_KEY;
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function sessionStore(): Store | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

let marks: () => MarkStore | null = browserMarkStore;
/** Tests only: where the session record is read from. */
export function setMarkStoreForTests(store: (() => MarkStore | null) | null): void {
  marks = store ?? browserMarkStore;
}

function sameMark(a: SessionMark | null, b: SessionMark | null): boolean {
  return a === b || (a !== null && b !== null && a.tag === b.tag);
}
function markFrom(raw: unknown): SessionMark | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { tag, at } = raw as Record<string, unknown>;
  return typeof tag === "string" && typeof at === "number" && Number.isFinite(at) ? { tag, at } : null;
}

let cache: Map<string, UnsavedPlan> | null = null;
let cacheOwner: SessionMark | null = null;

/** Drops every kept plan, in memory and in this tab's storage. */
function forget(owner: SessionMark | null): Map<string, UnsavedPlan> {
  cache = new Map();
  cacheOwner = owner;
  try { sessionStore()?.removeItem(KEY); } catch { /* storage off: nothing kept there */ }
  return cache;
}

function all(): Map<string, UnsavedPlan> {
  const store = marks();
  const owner = currentSession(store);
  // Kept under another session, or under one that has ended: never shown, and removed at once.
  if (cache) return sameMark(cacheOwner, owner) && (owner === null || !hasEnded(store, owner)) ? cache : forget(owner);
  cache = new Map();
  cacheOwner = owner;
  try {
    const raw = sessionStore()?.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      const kept = markFrom((parsed as { owner?: unknown }).owner);
      if (!sameMark(kept, owner) || (kept !== null && hasEnded(store, kept))) return forget(owner);
      const plans = (parsed as { plans?: unknown }).plans;
      for (const [id, v] of Object.entries(typeof plans === "object" && plans !== null ? plans : {})) {
        const entry = v as { plan?: unknown; base?: unknown; versions?: unknown; legacy?: unknown; comparisonBase?: unknown } | null;
        const plan = planFromStore(entry?.plan);
        const base = planFromStore(entry?.base);
        const versions = typeof entry?.versions === "object" && entry.versions !== null ? planVersions(entry.versions) : null;
        const comparisonBase = planFromStore(entry?.comparisonBase);
        if (plan && base) cache.set(id, { plan, base, ...(versions && { versions }),
          ...(entry?.legacy === true && { legacy: true }), ...(comparisonBase && { comparisonBase }) });
      }
    }
  } catch { /* unreadable: nothing kept */ }
  return cache;
}

function persist(map: Map<string, UnsavedPlan>): void {
  try {
    const store = sessionStore();
    if (map.size === 0) store?.removeItem(KEY);
    else store?.setItem(KEY, JSON.stringify({ owner: cacheOwner, plans: Object.fromEntries(map) }));
  } catch { /* storage off or full: the copy in memory stays */ }
}

/** The session the browser holds now (null: none); a write started now belongs to it. */
export function currentOwner(): SessionMark | null {
  return currentSession(marks());
}
/** Whether `owner` is still the browser's live session: not ended, not replaced by a sign-in, and still signed out if null. */
export function ownerIsCurrent(owner: SessionMark | null): boolean {
  const store = marks();
  return sameMark(owner, currentSession(store)) && (owner === null || !hasEnded(store, owner));
}
/** Where the session record is read from (tests give their own). */
export function markStore(): MarkStore | null {
  return marks();
}

export const unsavedPlans = {
  get: (documentId: string): UnsavedPlan | undefined => all().get(documentId),
  has: (documentId: string): boolean => all().has(documentId),
  /** Whether any work has a change the server does not hold yet (under the current session). */
  any: (): boolean => all().size > 0,
  /**
   * `owner`: the session the plan was written under. A write that ends after that session ended (a sign-out, here
   * or in another tab, or another person's sign-in) keeps nothing: the plan is never tied to the next session.
   */
  set: (documentId: string, value: UnsavedPlan, owner?: SessionMark | null): void => {
    if (owner !== undefined && !ownerIsCurrent(owner)) return;
    const map = all(); map.set(documentId, value); persist(map);
  },
  delete: (documentId: string, owner?: SessionMark | null): void => {
    if (owner !== undefined && !ownerIsCurrent(owner)) return;
    const map = all(); if (map.delete(documentId)) persist(map);
  },
  clear: (): void => { const map = all(); map.clear(); persist(map); },
};

/** Forgets the copy in memory, as a reloaded page does; the next read comes from sessionStorage. */
export function dropUnsavedMemory(): void {
  cache = null;
}

// Leaving the page while a plan is not on the server: the browser asks first. The guard belongs to the store, not
// to a panel, so a dialog closed after a failed or still pending write (the panel unmounted) keeps it, as does a
// reloaded tab whose kept plan was never opened again. Nothing is asked once the session ended (`all` forgets then).
let guarded = false;
function guardLeaving(): void {
  if (guarded || typeof window === "undefined") return;
  guarded = true;
  window.addEventListener("beforeunload", (e) => {
    if (!unsavedPlans.any()) return;
    e.preventDefault();
    e.returnValue = "";
  });
}
guardLeaving();
