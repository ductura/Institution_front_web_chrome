// ED-POB-23: the most words a faculty profile allows in the abstract, per language. The data is Lekta's own,
// copied out of its verified profiles (kept beside the pinned package) so the editor does not load the whole
// catalogue; the test compares them.
import limits from "../../../../../lekta/ductura/abstract-limits.json";

export type AbstractMax = { readonly hr: number | null; readonly en: number | null };

/** The limits of one profile; null when the profile sets none (the editor's default range then holds). */
export function abstractMaxOf(profileId: string): AbstractMax | null {
  const row = Object.hasOwn(limits, profileId) ? (limits as unknown as Record<string, [number | null, number | null]>)[profileId] : undefined;
  return row ? { hr: row[0], en: row[1] } : null;
}
