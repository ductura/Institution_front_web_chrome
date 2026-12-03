// Daniel 3. 12.: a person's own pinned places in the side bar, at most five. Kept in this browser for
// now (localStorage "ductura.pins.v1.<person>"); the server keeps them once its me/pins route exists (SRV-ME-PINS).
// Blocked or throwing storage does not break the shell: the pins then hold for this visit only.

/** One pinned place: the route inside the app (no base) and the name it shows in the side bar. */
export type Pin = { readonly href: string; readonly label: string };

export const MAX_PINS = 5;
const PREFIX = "ductura.pins.v1.";

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

const storage = (): Store | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
};

/** The session has no stable id yet: role, institution and name tell one person's pins on a shared computer. */
export function pinsKey(person: { role: string; institutionSlug: string | null; displayName: string | null }): string {
  return `${PREFIX}${person.role}.${person.institutionSlug ?? ""}.${person.displayName ?? ""}`;
}

const isPin = (value: unknown): value is Pin => {
  if (typeof value !== "object" || value === null) return false;
  const { href, label } = value as Partial<Record<keyof Pin, unknown>>;
  return typeof href === "string" && href.startsWith("/") && typeof label === "string" && label.length > 0;
};

const samePlace = (href: string) => (pin: Pin) => href === pin.href;

export function readPins(key: string, store: Store | null = storage()): Pin[] {
  try {
    const raw = store?.getItem(key);
    const parsed: unknown = raw == null ? [] : JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isPin).slice(0, MAX_PINS) : [];
  } catch {
    return [];
  }
}

export function writePins(key: string, pins: readonly Pin[], store: Store | null = storage()): void {
  try {
    if (pins.length === 0) store?.removeItem(key);
    else store?.setItem(key, JSON.stringify(pins.slice(0, MAX_PINS)));
  } catch {
    // The pins hold for this visit only.
  }
}

/** Pins the place, or unpins it if pinned; a sixth place is not pinned. */
export function togglePin(pins: readonly Pin[], pin: Pin): Pin[] {
  if (pins.some(samePlace(pin.href))) return pins.filter((p) => !samePlace(pin.href)(p));
  return pins.length >= MAX_PINS ? [...pins] : [...pins, pin];
}

/** The pin at `from` moved to `to` (dragged in the side bar, or Alt and an arrow); out of range keeps the order. */
export function movePin(pins: readonly Pin[], from: number, to: number): Pin[] {
  const next = [...pins];
  if (from < 0 || from >= next.length || to < 0 || to >= next.length || from === to) return next;
  const [pin] = next.splice(from, 1);
  if (pin !== undefined) next.splice(to, 0, pin);
  return next;
}

/** On sign-out the pins of every person leave this browser (shared lab computers). */
export function forgetAllPins(store: Store | null = storage()): void {
  try {
    if (store === null) return;
    const keys: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (key?.startsWith(PREFIX)) keys.push(key);
    }
    for (const key of keys) store.removeItem(key);
  } catch {
    // Nothing more to do.
  }
}
