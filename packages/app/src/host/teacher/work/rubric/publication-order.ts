// ARH-S9b: a publication SETS what the student sees, so publishing A, then B, then A again is three publications. The
// order number says which run of attempts a publication belongs to: trying the same one again keeps the number, and
// sending any other publication of the work in between, from one work or from the bulk bar, starts a new one. It is
// part of the key's content, so an A whose answer was lost before B is never repeated with its old key: the server
// would answer with the first A although the student sees B. An A that is still the latest one adds nothing there.
import { browserMarkStore, currentSession } from "@/client/session-marks";

// In memory only: `said` holds the teacher's text. Over the limit the longest unused work is forgotten, and because
// the numbers never repeat its next attempt is only a new one.
const MAX_WORKS = 500;
let session: string | null = null;
let count = 0;
const latest = new Map<string, { said: string; order: number }>();

/** The number of this attempt to publish `said` (what is published, as text) for the work. Ask right before sending. */
export function publicationOrder(documentId: string, said: string): number {
  const now = currentSession(browserMarkStore())?.tag ?? null;
  if (now !== session) { latest.clear(); session = now; }
  const before = latest.get(documentId);
  const order = before?.said === said ? before.order : (count += 1);
  latest.delete(documentId);
  latest.set(documentId, { said, order });
  if (latest.size > MAX_WORKS) latest.delete(latest.keys().next().value!);
  return order;
}
