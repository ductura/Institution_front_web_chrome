import { LEFT_PARTS, RIGHT_GROUPS, type LayoutPreferences, type LeftPart, type PanelGroup } from "./preferences";

/**
 * ED-OGL-7: applies the choice made in "Prilagodi panele" (stored by the dialog under `ductura.editor.panels.v1`) to the
 * real side panels. The choice names, per device and layout, the left parts and the right groups that are on, in order.
 * Without a stored choice nothing changes; unknown ids are dropped; the Mentor group ("work") is never hidden.
 */
export const PANELS_KEY = "ductura.editor.panels.v1";
/** Sent on `window` by the dialog after it saves, so a mounted editor re-reads the choice. */
export const PANELS_CHANGED = "ductura:panels-changed";

export type PanelsChoice = { readonly left: readonly LeftPart[]; readonly right: readonly PanelGroup[] };

const ALWAYS_ON: PanelGroup = "work";

function ids<T extends string>(value: unknown, known: readonly T[]): T[] {
  const out: T[] = [];
  for (const id of Array.isArray(value) ? value : []) {
    if ((known as readonly unknown[]).includes(id) && !out.includes(id as T)) out.push(id as T);
  }
  return out;
}

/** The stored choice of the active layout for the device, or null when there is none or it is damaged. */
export function readPanelsChoice(phone: boolean, storage: Pick<Storage, "getItem"> | null = safeStorage()): PanelsChoice | null {
  try {
    const raw = storage?.getItem(PANELS_KEY) ?? null;
    if (raw === null) return null;
    const stored = JSON.parse(raw) as Record<string, unknown>;
    const device = stored[phone ? "mobile" : "desktop"] as Record<string, unknown> | undefined;
    if (typeof device !== "object" || device === null) return null;
    const active = device.active === 1 || device.active === 2 ? device.active : 0;
    const slot = (device[String(active)] ?? (Array.isArray(device.slots) ? device.slots[active] : undefined)) as Record<string, unknown> | undefined;
    if (typeof slot !== "object" || slot === null) return null;
    return { left: ids(slot.left, LEFT_PARTS), right: ids(slot.right, RIGHT_GROUPS) };
  } catch {
    return null;
  }
}

/** The preferences with the chosen parts shown, in the chosen order, and the rest hidden. */
export function applyPanelsChoice(prefs: LayoutPreferences, choice: PanelsChoice | null): LayoutPreferences {
  if (choice === null) return prefs;
  const leftRest = LEFT_PARTS.filter((part) => !choice.left.includes(part));
  const right = choice.right.includes(ALWAYS_ON) ? choice.right : [ALWAYS_ON, ...choice.right];
  const rightRest = RIGHT_GROUPS.filter((group) => !right.includes(group));
  return {
    left: { ...prefs.left, order: [...choice.left, ...leftRest], hideParts: leftRest },
    right: { ...prefs.right, groups: [...right, ...rightRest], hideGroups: rightRest },
  };
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}
