import type { WorkMessage } from "@/client/work-messages";

/** ED-CIJELI D12 (mentor3.js "novo"): the time of the last time this reader opened the messages, kept in this browser. */
const keyOf = (documentId: string, role: string) => `ductura.messages.seen.${documentId}.${role}`;

export function readMessagesSeen(documentId: string, role: string, storage: Pick<Storage, "getItem"> | null = safe()): number | null {
  try {
    const raw = storage?.getItem(keyOf(documentId, role));
    const n = raw == null ? NaN : Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

export function writeMessagesSeen(documentId: string, role: string, at: number, storage: Pick<Storage, "setItem"> | null = safe()): void {
  try { storage?.setItem(keyOf(documentId, role), String(Math.floor(at))); } catch { /* the marker only fades later */ }
}

/** Ids of the other side's messages written after the last visit; without a record nothing is new. */
export function freshMessageIds(messages: readonly WorkMessage[], role: WorkMessage["senderRole"], seenAt: number | null): ReadonlySet<string> {
  if (seenAt === null) return new Set();
  return new Set(messages.filter((m) => m.senderRole !== role && Date.parse(m.createdAt) > seenAt).map((m) => m.id));
}

function safe(): Storage | null {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}
