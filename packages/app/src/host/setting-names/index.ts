import { TIME_ZONES, zoneLabel } from "../settings/region/region";
import { GROUP_NAMES, INSTITUTION_KEY_NAMES, KEY_NAMES, VALUE_NAMES } from "./names.hr";
import { profileName } from "./profiles.hr";

/**
 * The Croatian names of the settings catalogue (D-298): one source for every screen that lists settings. A person never
 * reads a raw key or a raw value; the test beside this module fails when the catalogue gets one without a name.
 */
export const UNNAMED = { key: "Postavka bez naziva", value: "Vrijednost bez naziva", group: "Ostalo" } as const;

/** Only the names written here count: "constructor" and the like are no names. */
const named = (names: Readonly<Record<string, string>> | undefined, key: string): string | null =>
  names !== undefined && Object.hasOwn(names, key) ? names[key] ?? null : null;

/** `reader` "institution": the value is set for the institution's users, so a name never says "you". */
export function settingName(key: string, reader: "self" | "institution" = "self"): string {
  return (reader === "institution" ? named(INSTITUTION_KEY_NAMES, key) : null) ?? named(KEY_NAMES, key) ?? UNNAMED.key;
}

export function groupName(group: string | null | undefined): string {
  return named(GROUP_NAMES, group ?? "") ?? UNNAMED.group;
}

function enumName(key: string, value: string): string | null {
  if (key === "lekta.profile") return profileName(value);
  if (key === "locale.time_zone") {
    const zone = TIME_ZONES.find((z) => z === value);
    return zone === undefined ? null : zoneLabel(zone, "hr");
  }
  return named(Object.hasOwn(VALUE_NAMES, key) ? VALUE_NAMES[key] : undefined, value);
}

/** What a person reads for a value: a number stays a number, an on/off value and an enum get a name. */
export function valueName(key: string, value: unknown): string {
  if (typeof value === "boolean") return value ? "uključeno" : "isključeno";
  if (typeof value === "number") return String(value);
  return (typeof value === "string" ? enumName(key, value) : null) ?? UNNAMED.value;
}
