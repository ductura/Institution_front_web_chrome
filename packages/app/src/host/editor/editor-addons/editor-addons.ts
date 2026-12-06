// "Dodaci editora" (prototype rich.js MODS): the student's own on/off for the formula and code add-ons.
// The assignment's tools are a CEILING: formulas the assignment does not offer cannot be switched on. The choice is
// the student's, per work, kept in this browser only; absent means "as the profile and assignment say".
import type { ToolKey } from "../rules/profiles.ts";

export type AddonKey = "formula" | "code";
export const ADDON_KEYS: readonly AddonKey[] = ["formula", "code"];
export type AddonChoices = Partial<Record<AddonKey, boolean>>;
/** Why the add-on is as it is: the profile's default, the assignment's ceiling or the student's own choice. */
export type AddonReason = "profileOn" | "profileOff" | "ceiling" | "choice";

const PREFIX = "ductura:editor:addons:";
const EVENT = "ductura:editor-addons";
/** Choices that could not be written to the storage: they last this visit. */
const visit = new Map<string, AddonChoices>();

export const addonsStorageKey = (work: string): string => PREFIX + work;

const offered = (key: AddonKey, tools: readonly ToolKey[]): boolean => tools.includes(key);

/** Whether the add-on can be switched on at all: formulas only where the assignment offers them. */
export function addonCanBeOn(key: AddonKey, tools: readonly ToolKey[]): boolean {
  return key === "formula" ? offered("formula", tools) : true;
}

/** The add-on as the profile and assignment have it, before the student chooses. */
export function addonDefault(key: AddonKey, tools: readonly ToolKey[]): boolean {
  return offered(key, tools);
}

export function addonOn(key: AddonKey, tools: readonly ToolKey[], choices: AddonChoices): boolean {
  if (!addonCanBeOn(key, tools)) return false;
  return choices[key] ?? addonDefault(key, tools);
}

export function addonReason(key: AddonKey, tools: readonly ToolKey[], choices: AddonChoices): AddonReason {
  if (!addonCanBeOn(key, tools)) return "ceiling";
  if (choices[key] !== undefined) return "choice";
  return addonDefault(key, tools) ? "profileOn" : "profileOff";
}

function parse(raw: string | null): AddonChoices {
  if (!raw) return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return {};
    const out: AddonChoices = {};
    for (const key of ADDON_KEYS) {
      const v = (value as Record<string, unknown>)[key];
      if (typeof v === "boolean") out[key] = v;
    }
    return out;
  } catch { return {}; }
}

export function readAddonChoices(work: string): AddonChoices {
  const kept = visit.get(work);
  if (kept) return kept;
  try { return parse(window.localStorage.getItem(addonsStorageKey(work))); } catch { return {}; }
}

/** Keeps the student's choice for one add-on; the other choices stay. */
export function keepAddonChoice(work: string, key: AddonKey, on: boolean): AddonChoices {
  const next: AddonChoices = { ...readAddonChoices(work), [key]: on };
  try {
    window.localStorage.setItem(addonsStorageKey(work), JSON.stringify(next));
    visit.delete(work);
  } catch { visit.set(work, next); /* the choice lasts this visit */ }
  window.dispatchEvent(new CustomEvent<string>(EVENT, { detail: work }));
  return next;
}

/** Follows choices made in the dialog; returns the function that stops following. */
export function watchAddonChoices(work: string, on: (choices: AddonChoices) => void): () => void {
  const heard = (event: Event) => { if ((event as CustomEvent<string>).detail === work) on(readAddonChoices(work)); };
  window.addEventListener(EVENT, heard);
  return () => window.removeEventListener(EVENT, heard);
}

/** Test only: forgets the choices kept for this visit. */
export function resetAddonsForTest(): void { visit.clear(); }
