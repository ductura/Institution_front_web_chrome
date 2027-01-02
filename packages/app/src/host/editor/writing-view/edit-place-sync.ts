// ED-POB-10.b: the place of the last edit also lives on the server (work.editing-place), so another device finds it.
import { browserTransport, createApi } from "@/client/api";

export type Place = { block: string; offset: number };

/** What this device last gave the server and the server's time of it; tells another device's place from its own. */
type Mark = { sent: string | null; savedAt: string | null };

/** How long after the place stops changing it goes to the server. */
export const SERVER_MS = 5000;

const markKey = (key: string) => key + ".server";

/** After a sign-out: this tab may have marked a send before it saw that the other tab emptied the storage. */
export function forgetMark(key: string): void {
  try { window.localStorage.removeItem(markKey(key)); } catch { /* nothing kept there */ }
}

function readMark(key: string): Mark {
  try {
    const mark = JSON.parse(window.localStorage.getItem(markKey(key)) ?? "null") as Partial<Mark> | null;
    return { sent: mark?.sent ?? null, savedAt: mark?.savedAt ?? null };
  } catch { return { sent: null, savedAt: null }; }
}

function keepMark(key: string, mark: Mark) {
  try { window.localStorage.setItem(markKey(key), JSON.stringify(mark)); } catch { /* nothing kept here */ }
}

/**
 * The server's place, only when some other device put it there: this device's own is never newer than what it keeps
 * itself. Null on any failure, or when `usable` refuses the answer; the place on the device then stands and nothing is
 * marked.
 */
export async function otherDevicePlace(documentId: string, key: string, usable: (place: Place) => boolean): Promise<Place | null> {
  try {
    const answer = await createApi()("work.editing-place.get", { params: { documentId }, query: undefined, body: undefined });
    if (!answer.ok) return null;
    const { place, savedAt } = answer.body;
    if (!place) return null;
    const mark = readMark(key);
    const raw = JSON.stringify({ block: place.block, offset: place.offset });
    const found = { block: place.block, offset: place.offset };
    if (savedAt === mark.savedAt || raw === mark.sent || !usable(found)) return null;
    keepMark(key, { sent: raw, savedAt });
    return found;
  } catch { return null; }
}

/** Sends the place unless the server already has it. A failure is silent: the next change sends again. */
export async function sendPlace(documentId: string, key: string, place: Place, mayKeep: () => boolean): Promise<void> {
  const raw = JSON.stringify(place);
  const mark = readMark(key);
  if (raw === mark.sent) return;
  // Marked before sending: a page that is closing may never read the answer.
  keepMark(key, { sent: raw, savedAt: mark.savedAt });
  try {
    const api = createApi({ fetchImpl: (input, init) => browserTransport(input, { ...init, keepalive: true }) });
    const answer = await api("work.editing-place.put", { params: { documentId }, query: undefined, body: { place } });
    if (!mayKeep() || readMark(key).sent !== raw) return;
    keepMark(key, answer.ok ? { sent: raw, savedAt: answer.body.savedAt } : mark);
  } catch {
    if (mayKeep() && readMark(key).sent === raw) keepMark(key, mark);
  }
}
