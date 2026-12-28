/**
 * ED-OFFLINE-OTVORI: who this page last confirmed as signed in, from an answer of the session read
 * (`me` in api.ts): the person's opaque journal scope, kept in this page's memory only. The shell reads
 * the session once when it loads, so a page another person signed in to never names the person
 * before them. Unknown until a read answers; a signed-out answer forgets it.
 */

const SCOPE = /^[0-9a-f]{64}$/;

const subscribers = new Set<() => void>();

export function subscribePagePerson(listener: () => void): () => void {
  subscribers.add(listener);
  return () => { subscribers.delete(listener); };
}

let confirmed: string | null = null;

/** The journal scope of the last answered session read of this page, or null. */
export function pagePerson(): string | null {
  return confirmed;
}

/** Records the person of an answered session read; anything but an opaque scope forgets the person. */
export function notePagePerson(scope: unknown): void {
  const next = typeof scope === "string" && SCOPE.test(scope) ? scope : null;
  if (next === confirmed) return;
  confirmed = next;
  for (const listener of subscribers) listener();
}
