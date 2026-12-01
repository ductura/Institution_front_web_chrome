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

export function readPublishAttempt(session: PublishSession, courseId: string): PublishAttempt | null {
  try {
    const saved = window.sessionStorage.getItem(storageKey(session, courseId));
    if (saved === null) return null;
    const attempt = JSON.parse(saved) as Partial<PublishAttempt> | null;
    if (typeof attempt?.id !== "string" || typeof attempt.title !== "string"
      || typeof attempt.requestKey !== "string" || !attempt.requestKey) return null;
    return {
      id: attempt.id, title: attempt.title, requestKey: attempt.requestKey,
      ...(typeof attempt.assignmentId === "string" && attempt.assignmentId ? { assignmentId: attempt.assignmentId } : {}),
    };
  } catch {
    return null;
  }
}

export function rememberPublishAttempt(session: PublishSession, courseId: string, attempt: PublishAttempt): void {
  try {
    window.sessionStorage.setItem(storageKey(session, courseId), JSON.stringify(attempt));
  } catch {
    // Recovery stays unknown if the browser cannot keep the attempt.
  }
}

export function markPublishCreated(session: PublishSession, courseId: string, id: string, assignmentId: string): void {
  const attempt = readPublishAttempt(session, courseId);
  if (attempt?.id === id) rememberPublishAttempt(session, courseId, { ...attempt, assignmentId });
}

export function forgetPublishAttempt(session: PublishSession, courseId: string, id: string): void {
  if (readPublishAttempt(session, courseId)?.id !== id) return;
  try {
    window.sessionStorage.removeItem(storageKey(session, courseId));
  } catch {
    // The record may have been cleared or storage may be unavailable.
  }
}
