import { slidesFromLatest } from "../slides/read";
import { readLatestKind, type LatestKind } from "./latest-kind";
import { sheetFromLatest } from "./sheet/read";

/** Created for one opening. A retry starts a new read, even after an error. */
export function kindReaders() {
  const pending = new Map<string, Promise<LatestKind>>();
  function latest(id: string) {
    const active = pending.get(id);
    if (active) return active;
    const request = readLatestKind(id).finally(() => pending.delete(id));
    pending.set(id, request);
    return request;
  }
  return {
    slides: async (id: string) => slidesFromLatest(await latest(id)),
    sheet: async (id: string) => sheetFromLatest(await latest(id)),
  };
}
