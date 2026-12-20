import codec from "./studio-codec.js";
import { studioFileDigest } from "./studio-package";

export type StudioResumeScope = { studentId?: string | undefined; documentId: string };
export type StudioResume = { selectedIds: string[]; includeHistory: boolean };

const prefix = "ductura:studio:pending:v1:";
const ttl = 24 * 60 * 60 * 1000;
const maxRecords = 8;
const validKey = (key: string | null): key is string =>
  !!key && key.startsWith(prefix) && /^[a-f0-9]{64}$/.test(key.slice(prefix.length));

// Bind the selection to this account, work and exact bytes, independent of the file name.
export async function studioResumeKey({ studentId, documentId }: StudioResumeScope, file: File): Promise<string | null> {
  if (!studentId?.trim() || !documentId.trim()) return null;
  try {
    const digest = await studioFileDigest(file);
    return prefix + await codec.sha256(JSON.stringify([studentId, documentId, digest]));
  } catch {
    return null;
  }
}

// This is an untrusted hint. Never treat it as consent, a receipt or a source
// of attachment references. The caller must match the IDs to the reopened file.
function validSelection(value: unknown): value is StudioResume {
  if (!value || typeof value !== "object") return false;
  const { selectedIds, includeHistory } = value as Partial<StudioResume>;
  return typeof includeHistory === "boolean" && Array.isArray(selectedIds) &&
    selectedIds.length > 0 && selectedIds.length <= 500 &&
    selectedIds.every(id => typeof id === "string" && /^blk_[a-f0-9]{32}$/.test(id)) &&
    new Set(selectedIds).size === selectedIds.length;
}

function read(raw: string | null, now: number): (StudioResume & { savedAt: number }) | null {
  if (!raw || raw.length > 20_000) return null;
  try {
    const value = JSON.parse(raw);
    const savedAt = value?.savedAt;
    if (!Number.isSafeInteger(savedAt) || savedAt > now || now - savedAt >= ttl ||
        !validSelection(value) || Object.keys(value).length !== 3) return null;
    return { selectedIds: value.selectedIds, includeHistory: value.includeHistory, savedAt };
  } catch {
    return null;
  }
}

// Prune expired records even when the student never reopens the original file.
function prune(store: Storage, key: string, now: number, saving: boolean) {
  const others: { name: string; savedAt: number }[] = [];
  for (let i = store.length - 1; i >= 0; i--) {
    const name = store.key(i);
    if (!validKey(name) || name === key) continue;
    const record = read(store.getItem(name), now);
    if (record) others.push({ name, savedAt: record.savedAt });
    else store.removeItem(name);
  }
  if (saving && others.length >= maxRecords) {
    for (const old of others.sort((a, b) => b.savedAt - a.savedAt).slice(maxRecords - 1)) store.removeItem(old.name);
  }
}

export function loadStudioResume(key: string | null): StudioResume | null {
  if (!validKey(key)) return null;
  try {
    const now = Date.now();
    const store = window.localStorage;
    prune(store, key, now, false);
    const raw = store.getItem(key);
    const record = read(raw, now);
    if (record) return { selectedIds: record.selectedIds, includeHistory: record.includeHistory };
    if (raw !== null) store.removeItem(key);
  } catch {
    // Storage may be disabled in this browser.
  }
  return null;
}

export function saveStudioResume(key: string | null, selection: StudioResume): boolean {
  if (!validKey(key) || !validSelection(selection)) return false;
  try {
    const savedAt = Date.now();
    const { selectedIds, includeHistory } = selection;
    const store = window.localStorage;
    prune(store, key, savedAt, true);
    store.setItem(key, JSON.stringify({ selectedIds, includeHistory, savedAt }));
    return true;
  } catch {
    return false;
  }
}

export function clearStudioResume(key: string | null): boolean {
  if (!validKey(key)) return false;
  try {
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
