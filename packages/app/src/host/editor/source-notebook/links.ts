// ED-NOV-14: links between the student's notes. The server keeps no link field on a note, so the links stay on
// this device, beside the work and never in it: no document, export or submission carries them.
export type NoteLinks = ReadonlyMap<string, readonly string[]>;

export const noteKey = (entry: { source: { id: string }; id: string }) => JSON.stringify([entry.source.id, entry.id]);

type Store = Pick<Storage, "getItem" | "setItem">;
const storeKey = (documentId: string) => `ductura.editor.note-links:${documentId}`;

export function readLinks(documentId: string, store?: Store): NoteLinks {
  try {
    const value: unknown = JSON.parse((store ?? localStorage).getItem(storeKey(documentId)) ?? "[]");
    return new Map((Array.isArray(value) ? value : []).flatMap((row) =>
      Array.isArray(row) && typeof row[0] === "string" && Array.isArray(row[1])
        ? [[row[0], row[1].filter((to): to is string => typeof to === "string")] as const] : []));
  } catch {
    return new Map();
  }
}

export function writeLinks(documentId: string, links: NoteLinks, store?: Store): boolean {
  try {
    (store ?? localStorage).setItem(storeKey(documentId), JSON.stringify([...links]));
    return true;
  } catch {
    return false;
  }
}

export function withLink(links: NoteLinks, from: string, to: string, on: boolean): NoteLinks {
  const rest = (links.get(from) ?? []).filter((key) => key !== to);
  const list = on && from !== to ? [...rest, to] : rest;
  const next = new Map(links);
  if (list.length > 0) next.set(from, list);
  else next.delete(from);
  return next;
}

/** The notes that link to this one. */
export const backLinks = (links: NoteLinks, key: string): string[] =>
  [...links].flatMap(([from, to]) => (to.includes(key) ? [from] : []));
