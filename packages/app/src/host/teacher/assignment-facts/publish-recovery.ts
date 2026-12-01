const prefix = "ductura.nastavnik.prekinuta-objava.";

export function rememberPublishAttempt(id: string, courseId: string, requestKey: string): void {
  try {
    window.sessionStorage.setItem(prefix + id, JSON.stringify({ courseId, requestKey }));
  } catch {
    // Recovery stays unknown if the browser cannot keep the attempt.
  }
}

export function recoverPublishKey(id: string | null, courseId: string | null): string | null {
  if (id === null || courseId === null) return null;
  try {
    const saved = window.sessionStorage.getItem(prefix + id);
    if (saved === null) return null;
    const attempt = JSON.parse(saved) as { courseId?: unknown; requestKey?: unknown } | null;
    return attempt?.courseId === courseId && typeof attempt.requestKey === "string" && attempt.requestKey !== ""
      ? attempt.requestKey : null;
  } catch {
    return null;
  }
}

export function forgetPublishAttempt(id: string | null): void {
  if (id === null) return;
  try {
    window.sessionStorage.removeItem(prefix + id);
  } catch {
    // The record may have been cleared or storage may be unavailable.
  }
}
