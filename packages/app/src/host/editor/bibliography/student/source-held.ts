/**
 * ED-POB-28: records of an import that did not become sources (incomplete, of an unsupported type, or a possible
 * double) wait here for the student's decision. The document refuses an incomplete source, so they stay on this device,
 * per work, as the plan and the states; at sign-out they are put aside with the other personal notes.
 */
import type { RefRecord } from "./import-refs";

/** `n` is the place of the record in the imported text; `of` the source it may repeat. */
export type HeldRecord = {
  n: number; record: RefRecord; of?: string;
  /** A same-batch DOI match whose DOI the document cannot retain. */
  doiMatch?: { type: string; title: string; year: number };
};

const KEY = (documentId: string) => `ductura.editor.source-held:${documentId}`;
type Store = Pick<Storage, "getItem" | "setItem">;
const local = (): Store | null => { try { return globalThis.localStorage ?? null; } catch { return null; } };

const isHeld = (v: unknown): v is HeldRecord => {
  const held = v as HeldRecord | null;
  return typeof held?.n === "number" && typeof held.record?.type === "string" && Array.isArray(held.record.authors)
    && held.record.authors.every((a) => typeof a === "object" && a !== null);
};

export function readHeld(documentId: string, store: Store | null = local()): HeldRecord[] {
  try {
    const parsed: unknown = JSON.parse(store?.getItem(KEY(documentId)) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isHeld).map(({ doiMatch, ...item }) => {
      if (typeof item.of !== "string" || typeof doiMatch?.type !== "string"
        || typeof doiMatch.title !== "string" || !Number.isInteger(doiMatch.year)) return item;
      return { ...item, doiMatch };
    });
  } catch { return []; }
}

/** False when the device did not take them, so the student can be told before closing the window. */
export function writeHeld(documentId: string, held: readonly HeldRecord[], store: Store | null = local()): boolean {
  try {
    if (!store) return false;
    store.setItem(KEY(documentId), JSON.stringify(held));
    return true;
  } catch { return false; }
}

/** The same file imported again adds nothing twice. */
export function addHeld(held: readonly HeldRecord[], more: readonly HeldRecord[]): HeldRecord[] {
  const key = ({ n, record }: HeldRecord) => JSON.stringify(record.title ? record : [n, record]);
  const seen = new Set(held.map(key));
  return [...held, ...more.filter((item) => !seen.has(key(item)) && seen.add(key(item)))];
}
