// FAK-3: the names of Lekta's profiles, from its catalogue of institutions and its registry of profiles. Loaded only
// when "Zahtjevi rada" opens. The server sends the id alone.
import catalog from "../../../../../../lekta/data/catalog/zagreb-catalog.json";
import registry from "../../../../../../lekta/data/profiles/verified-profiles-index.json";
import { workRulesHr as t } from "./messages.hr";

export type ProfileName = { readonly id: string; readonly unitId: string; readonly faculty: string; readonly kind: string; /** Named only where the faculty has more profiles of the kind. */ readonly study: string | null };

type Entry = { id: string; unitId: string; workTypes: string[]; programs?: string[]; variantLabel?: string };
const KINDS: Readonly<Record<string, string>> = t.kinds;

export function namesOf(universities: readonly { units: readonly { id: string; name: string }[] }[], entries: readonly Entry[]): ReadonlyMap<string, ProfileName> {
  const units = new Map(universities.flatMap((u) => u.units.map((unit) => [unit.id, unit.name] as const)));
  const kindOf = (e: Entry) => (e.workTypes.length === 0 ? t.kinds.any : e.workTypes.map((k) => KINDS[k] ?? t.kinds.any).join(", "));
  const alike = new Map<string, number>();
  const key = (e: Entry) => `${e.unitId} ${kindOf(e)}`;
  for (const e of entries) alike.set(key(e), (alike.get(key(e)) ?? 0) + 1);
  return new Map(entries.flatMap((e) => {
    const faculty = units.get(e.unitId);
    if (!faculty) return [];
    return [[e.id, { id: e.id, unitId: e.unitId, faculty, kind: e.variantLabel ?? kindOf(e), study: (alike.get(key(e)) ?? 0) > 1 ? (e.programs ?? []).join(", ") || null : null }] as const];
  }));
}

export const PROFILE_NAMES = namesOf(catalog, registry as readonly Entry[]);

const plain = (s: string) => s.toLocaleLowerCase("hr").normalize("NFD").replace(/[̀-ͯ]/gu, "").replace(/đ/gu, "d");

/** The faculties whose name holds every word of the search, each with its profiles; none for an empty search. */
export function searchFaculties(query: string, names: ReadonlyMap<string, ProfileName> = PROFILE_NAMES): readonly { unitId: string; faculty: string; profiles: readonly ProfileName[] }[] {
  const words = plain(query).split(/\s+/u).filter(Boolean);
  if (words.length === 0) return [];
  const found = new Map<string, { unitId: string; faculty: string; profiles: ProfileName[] }>();
  for (const name of names.values()) {
    if (!words.every((word) => plain(`${name.faculty} ${name.unitId}`).includes(word))) continue;
    const row = found.get(name.unitId) ?? { unitId: name.unitId, faculty: name.faculty, profiles: [] };
    row.profiles.push(name);
    found.set(name.unitId, row);
  }
  return [...found.values()].sort((a, b) => a.faculty.localeCompare(b.faculty, "hr"));
}
