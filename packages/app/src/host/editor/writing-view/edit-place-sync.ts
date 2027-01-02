// ED-POB-10.b: the place of the last edit also lives on the server (work.editing-place), so another device finds it.
import { browserTransport, createApi } from "@/client/api";

export type Place = { block: string; offset: number };

/**
 * What this device last gave the server and the server's time of it; tells another device's place from its own.
 * `editedAt`: when the writing on this device last came to rest. `taken`: the place kept here came from another device.
 */
type Mark = { sent: string | null; savedAt: string | null; editedAt?: number; taken?: boolean };

/** Another device's place. Nothing is kept of it here until the person is there (`take`) or has refused it (`refuse`). */
export type OtherPlace = { readonly place: Place; readonly take: () => void; readonly refuse: () => void };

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
    return { sent: mark?.sent ?? null, savedAt: mark?.savedAt ?? null, editedAt: mark?.editedAt, taken: mark?.taken };
  } catch { return { sent: null, savedAt: null }; }
}

function keepMark(key: string, mark: Mark) {
  try { window.localStorage.setItem(markKey(key), JSON.stringify(mark)); } catch { /* nothing kept here */ }
}

/** Whether the place kept here is only another device's, taken over without writing here since. */
export const isTaken = (key: string): boolean => readMark(key).taken === true;

/**
 * The server's place, only when some other device put it there after the person last wrote here: this device's own is
 * never newer than what it keeps itself. Null on any failure; the place on the device then stands.
 */
export async function otherDevicePlace(documentId: string, key: string): Promise<OtherPlace | null> {
  try {
    const answer = await createApi()("work.editing-place.get", { params: { documentId }, query: undefined, body: undefined });
    if (!answer.ok) return null;
    const { place, savedAt } = answer.body;
    if (!place) return null;
    const mark = readMark(key);
    const raw = JSON.stringify({ block: place.block, offset: place.offset });
    const found = { block: place.block, offset: place.offset };
    if (savedAt === mark.savedAt || raw === mark.sent) return null;
    if (mark.editedAt !== undefined && savedAt !== null && mark.editedAt > Date.parse(savedAt)) return null;
    return {
      place: found,
      take: () => keepMark(key, { ...readMark(key), sent: raw, savedAt, taken: true }),
      refuse: () => keepMark(key, { ...readMark(key), savedAt }),
    };
  } catch { return null; }
}

/** Sends the place unless the server already has it. A failure is silent: the next change sends again. */
export async function sendPlace(documentId: string, key: string, place: Place, mayKeep: () => boolean): Promise<void> {
  const raw = JSON.stringify(place);
  const mark = readMark(key);
  // Marked before sending: a page that is closing may never read the answer. The person wrote here, so the place is this
  // device's own even when the server never gets it.
  keepMark(key, { ...mark, sent: raw, editedAt: Date.now(), taken: undefined });
  if (raw === mark.sent) return;
  try {
    const api = createApi({ fetchImpl: (input, init) => browserTransport(input, { ...init, keepalive: true }) });
    const answer = await api("work.editing-place.put", { params: { documentId }, query: undefined, body: { place } });
    if (!mayKeep() || readMark(key).sent !== raw) return;
    keepMark(key, { ...readMark(key), ...(answer.ok ? { savedAt: answer.body.savedAt } : { sent: mark.sent }) });
  } catch {
    if (mayKeep() && readMark(key).sent === raw) keepMark(key, { ...readMark(key), sent: mark.sent });
  }
}
