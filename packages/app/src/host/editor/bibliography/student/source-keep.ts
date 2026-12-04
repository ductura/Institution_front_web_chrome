/**
 * ED-CIJELI (C-49, prototype sources2.js srcKeep): an uncited source the student keeps in the list as "consulted
 * literature". The server has no field for it, so it stays on this device, per work, as the plan and the states.
 */
export type SourceKeep = Readonly<Record<string, true>>;

const KEY = (documentId: string) => `ductura.editor.source-keep:${documentId}`;
type Store = Pick<Storage, "getItem" | "setItem">;
const local = (): Store | null => { try { return globalThis.localStorage ?? null; } catch { return null; } };

export function readKeep(documentId: string, store: Store | null = local()): SourceKeep {
  try {
    const parsed: unknown = JSON.parse(store?.getItem(KEY(documentId)) ?? "{}");
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter(([, v]) => v === true)) as SourceKeep;
  } catch { return {}; }
}

export function toggleKeep(keep: SourceKeep, id: string): SourceKeep {
  const { [id]: kept, ...rest } = keep;
  return kept ? rest : { ...rest, [id]: true };
}

export function writeKeep(documentId: string, keep: SourceKeep, store: Store | null = local()): void {
  try { store?.setItem(KEY(documentId), JSON.stringify(keep)); } catch { /* a convenience */ }
}

/** Kept and still not cited, in the order of `sources`: a source that was cited since is no longer "consulted". */
export function consulted<T extends { id: string; places: readonly unknown[] }>(sources: readonly T[], keep: SourceKeep): T[] {
  return sources.filter((s) => keep[s.id] === true && s.places.length === 0);
}
