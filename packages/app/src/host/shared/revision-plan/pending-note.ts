import { browserMarkStore, currentSession, hasEnded } from "@/client/session-marks";
import { REVISION_NOTES_KEY } from "@/client/tab-data";

// Only called for an editable item returned by the server. A later round on
// the same item, even if it is returned again, starts with an empty reply.
export function noteDraft(key: string, tag: string | null) {
  const store = browserMarkStore();
  const owner = tag ? { tag, at: Date.now() } : null;
  const initial = currentSession(store)?.tag;
  function entries(): Map<string, string> | null {
    if (!owner || hasEnded(store, owner) || currentSession(store)?.tag !== initial) return null;
    const saved = JSON.parse(sessionStorage.getItem(REVISION_NOTES_KEY) ?? "null");
    if (saved?.owner !== owner.tag) return new Map();
    return new Map(Object.entries(saved.notes).filter((entry): entry is [string, string] =>
      typeof entry[1] === "string" && entry[1].length <= 2000));
  }
  return {
    read() {
      try { return entries()?.get(key) ?? ""; } catch { return ""; }
    },
    write(value: string) {
      try {
        const notes = entries();
        if (!owner || !notes) return false;
        if (value) notes.set(key, value);
        else notes.delete(key);
        if (!notes.size) sessionStorage.removeItem(REVISION_NOTES_KEY);
        else sessionStorage.setItem(REVISION_NOTES_KEY, JSON.stringify({ owner: owner.tag, notes: Object.fromEntries(notes) }));
        return true;
      } catch { return false; }
    },
  };
}
