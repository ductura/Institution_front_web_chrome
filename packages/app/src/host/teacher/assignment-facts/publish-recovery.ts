import { browserTransport, createApi } from "@/client/api";
import type { SessionMark } from "@/client/session-marks";
import { journalScopeOf, sessionTagOf } from "@/components/editor/EditorPage.scope";

const prefix = "ductura.nastavnik.prekinuta-objava.";

export type PublishSession = { scope: string; mark: SessionMark };

export async function readPublishSession(): Promise<PublishSession | null> {
  const at = Date.now();
  const api = createApi({ fetchImpl: (input, init) => browserTransport(input, { ...init, cache: "no-store" }) });
  const reply = await api("profile.me.get", { params: undefined, query: undefined, body: undefined }).catch(() => null);
  if (!reply?.ok || !reply.body.roles.includes("teacher")) return null;
  const scope = journalScopeOf(reply.body);
  const tag = sessionTagOf(reply.body);
  return scope && tag ? { scope, mark: { tag, at } } : null;
}

export function samePublishSession(a: PublishSession, b: PublishSession | null): boolean {
  return b !== null && a.scope === b.scope && a.mark.tag === b.mark.tag;
}

function storageKey(session: PublishSession, courseId: string): string {
  return prefix + JSON.stringify([session.scope, session.mark.tag, courseId]);
}

export type PublishAttempt = {
  id: string;
  title: string;
  requestKey: string;
  assignmentId?: string;
};

function parseAttempt(saved: string): PublishAttempt | null {
  const attempt = JSON.parse(saved) as Partial<PublishAttempt> | null;
  if (typeof attempt?.id !== "string" || typeof attempt.title !== "string"
    || typeof attempt.requestKey !== "string" || !attempt.requestKey) return null;
  return {
    id: attempt.id, title: attempt.title, requestKey: attempt.requestKey,
    ...(typeof attempt.assignmentId === "string" && attempt.assignmentId ? { assignmentId: attempt.assignmentId } : {}),
  };
}

export function readPublishAttempt(session: PublishSession, courseId: string): PublishAttempt | null {
  try {
    const saved = window.sessionStorage.getItem(storageKey(session, courseId));
    return saved === null ? null : parseAttempt(saved);
  } catch {
    return null;
  }
}

export function preparePublishAttempt(session: PublishSession, courseId: string, attempt: PublishAttempt):
  { kind: "ready" | "blocked" } | { kind: "existing"; attempt: PublishAttempt } {
  try {
    const key = storageKey(session, courseId);
    const saved = window.sessionStorage.getItem(key);
    if (saved !== null) {
      const current = parseAttempt(saved);
      if (current === null) return { kind: "blocked" };
      if (current.id !== attempt.id || current.requestKey !== attempt.requestKey || current.assignmentId) {
        return { kind: "existing", attempt: current };
      }
    }
    const record = JSON.stringify(attempt);
    window.sessionStorage.setItem(key, record);
    return { kind: window.sessionStorage.getItem(key) === record ? "ready" : "blocked" };
  } catch {
    return { kind: "blocked" };
  }
}

export function markPublishCreated(session: PublishSession, courseId: string, id: string, assignmentId: string): void {
  const attempt = readPublishAttempt(session, courseId);
  if (attempt?.id !== id) return;
  try {
    window.sessionStorage.setItem(storageKey(session, courseId), JSON.stringify({ ...attempt, assignmentId }));
  } catch {
    // The pending key can still identify this assignment in the server's list.
  }
}

export function forgetPublishAttempt(session: PublishSession, courseId: string, id: string): void {
  if (readPublishAttempt(session, courseId)?.id !== id) return;
  try {
    window.sessionStorage.removeItem(storageKey(session, courseId));
  } catch {
    // The record may have been cleared or storage may be unavailable.
  }
}
