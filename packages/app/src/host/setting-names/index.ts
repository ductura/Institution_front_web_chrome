import { TIME_ZONES, zoneLabel } from "../settings/region/region";
import { GROUP_NAMES, KEY_NAMES, VALUE_NAMES } from "./names.hr";
import { profileName } from "./profiles.hr";

/**
 * The Croatian names of the settings catalogue (D-298): one source for every screen that lists settings. A person never
 * reads a raw key or a raw value; the test beside this module fails when the catalogue gets one without a name.
 */
export const UNNAMED = { key: "Postavka bez naziva", value: "Vrijednost bez naziva", group: "Ostalo" } as const;

export function settingName(key: string): string {
  return KEY_NAMES[key] ?? UNNAMED.key;
}

export function groupName(group: string | null | undefined): string {
  return GROUP_NAMES[group ?? ""] ?? UNNAMED.group;
}

function enumName(key: string, value: string): string | null {
  if (key === "lekta.profile") return profileName(value);
  if (key === "locale.time_zone") {
    const zone = TIME_ZONES.find((z) => z === value);
    return zone === undefined ? null : zoneLabel(zone, "hr");
  }
  return VALUE_NAMES[key]?.[value] ?? null;
}

/** What a person reads for a value: a number stays a number, an on/off value and an enum get a name. */
export function valueName(key: string, value: unknown): string {
  if (typeof value === "boolean") return value ? "uključeno" : "isključeno";
  if (typeof value === "number") return String(value);
  return (typeof value === "string" ? enumName(key, value) : null) ?? UNNAMED.value;
}
