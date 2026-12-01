import type { CopyDraft, CopySession } from "./client";
import { MAX_SHIFT_DAYS } from "./model";

type Pending = { kind: "empty" | "blocked" } | { kind: "pending"; draft: CopyDraft };

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function pendingCopyKey(session: CopySession, sourceId: string): string {
  return "ductura.course-copy.pending:" + JSON.stringify([session.scope, session.mark.tag, sourceId]);
}

export function readPendingCopy(key: string): Pending {
  try {
    const raw = globalThis.sessionStorage.getItem(key);
    if (raw === null) return { kind: "empty" };
    const draft: Partial<CopyDraft> | null = JSON.parse(raw);
    if (draft === null || typeof draft !== "object" || Object.keys(draft).length !== 3
      || typeof draft.requestKey !== "string" || !UUID.test(draft.requestKey)
      || typeof draft.targetCourseId !== "string" || !UUID.test(draft.targetCourseId)
      || typeof draft.shiftDays !== "number" || !Number.isInteger(draft.shiftDays)
      || draft.shiftDays < 0 || draft.shiftDays > MAX_SHIFT_DAYS) return { kind: "blocked" };
    return { kind: "pending", draft: {
      requestKey: draft.requestKey, targetCourseId: draft.targetCourseId, shiftDays: draft.shiftDays,
    } };
  } catch {
    return { kind: "blocked" };
  }
}

function sameDraft(a: CopyDraft, b: CopyDraft): boolean {
  return a.requestKey === b.requestKey && a.targetCourseId === b.targetCourseId && a.shiftDays === b.shiftDays;
}

export function persistPendingCopy(key: string, draft: CopyDraft): boolean {
  const saved = readPendingCopy(key);
  if (saved.kind === "pending") return sameDraft(saved.draft, draft);
  if (saved.kind === "blocked") return false;
  try {
    globalThis.sessionStorage.setItem(key, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearPendingCopy(key: string, draft: CopyDraft): void {
  const saved = readPendingCopy(key);
  if (saved.kind !== "pending" || !sameDraft(saved.draft, draft)) return;
  try {
    globalThis.sessionStorage.removeItem(key);
  } catch {
    // If removal fails, a future retry still reuses the already confirmed key.
  }
}
