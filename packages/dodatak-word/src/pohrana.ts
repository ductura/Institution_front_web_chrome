// PROC-DODATAK-WORD: the link kept on this device, so reopening the same saved document goes on with it. Kept
// in the storage of Ductura's own origin (the pane is served from it), keyed by the document's address; never
// written into the document, so a copy of the file sent to someone else carries no token. Only the address,
// the token and identifiers, and what was sent (time, kind and length): never the text. A document that was
// never saved has no address and keeps its link only while the pane is open. A sign-out of Ductura in the same
// storage removes it (src/client/device-forget.ts: it is no display setting). Storage may be blocked or full:
// every access is guarded and the pane then works without it.

export type StoredLink = {
  readonly token: string;
  readonly linkId: string;
  readonly assignmentId: string;
};

export type SentEntry = {
  readonly recordId: string;
  readonly receivedAt: string;
  readonly characters: number;
  readonly trigger: "interval" | "save";
};

export type KeptState = { readonly link: StoredLink | null; readonly sent: readonly SentEntry[] };

export type KeyValue = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const STORAGE_KEY = "ductura.dodatak-word.v1";
/** The pane keeps the newest entries of what it sent; the work's page in Ductura lists all of them. */
export const MAX_SENT = 50;

const EMPTY: KeptState = { link: null, sent: [] };

type Book = Record<string, KeptState>;

function isLink(value: unknown): value is StoredLink {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.token === "string" && v.token !== "" && typeof v.linkId === "string" && typeof v.assignmentId === "string";
}

function isEntry(value: unknown): value is SentEntry {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.recordId === "string" && typeof v.receivedAt === "string" && typeof v.characters === "number"
    && (v.trigger === "interval" || v.trigger === "save");
}

function readBook(storage: KeyValue | null): Book {
  if (storage === null) return {};
  try {
    const parsed: unknown = JSON.parse(storage.getItem(STORAGE_KEY) ?? "{}");
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? parsed as Book : {};
  } catch {
    return {};
  }
}

/** The kept state of one document; a malformed entry reads as nothing kept. */
export function readKept(storage: KeyValue | null, url: string): KeptState {
  if (url === "") return EMPTY;
  const entry = readBook(storage)[url];
  if (typeof entry !== "object" || entry === null) return EMPTY;
  const link = isLink(entry.link) ? { token: entry.link.token, linkId: entry.link.linkId, assignmentId: entry.link.assignmentId } : null;
  const sent = Array.isArray(entry.sent) ? entry.sent.filter(isEntry).slice(0, MAX_SENT) : [];
  return { link, sent };
}

/** Keeps the state of one document (nothing for an unsaved one); false when storage refused it. */
export function writeKept(storage: KeyValue | null, url: string, state: KeptState): boolean {
  if (storage === null || url === "") return false;
  try {
    const book = readBook(storage);
    if (state.link === null && state.sent.length === 0) delete book[url];
    else book[url] = { link: state.link, sent: state.sent.slice(0, MAX_SENT) };
    if (Object.keys(book).length === 0) storage.removeItem(STORAGE_KEY);
    else storage.setItem(STORAGE_KEY, JSON.stringify(book));
    return true;
  } catch {
    return false;
  }
}

/** The browser's storage, or null where it is blocked. */
export function deviceStorage(): KeyValue | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
