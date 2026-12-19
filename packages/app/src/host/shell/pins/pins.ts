// Daniel 3. 12.: a person's own pinned places in the side bar, at most five. Kept in this browser for
// now (localStorage "ductura.pins.v1.<role>.<opaque id>"); the server keeps them once its me/pins route exists (SRV-ME-PINS).
// Blocked or throwing storage does not break the shell: the pins then hold for this visit only.

import { browserPinsStore, forgetPins, PINS_PREFIX } from "../../../../../../src/client/device-pins";

/** One pinned place: the route inside the app (no base) and the name it shows in the side bar. */
export type Pin = { readonly href: string; readonly label: string };

export const MAX_PINS = 5;
const PREFIX = PINS_PREFIX;
const SALT_KEY = `${PREFIX}salt`;

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

const storage = (): Store | null => browserPinsStore();

// Without storage the value is made once per visit and kept here, so the key stays the same across renders.
let visitSalt: string | null = null;

/** A random value made once in this browser, so the person's id below cannot be read back from a name. */
function browserSalt(store: Store | null): string {
  try {
    const kept = store?.getItem(SALT_KEY);
    if (kept) return kept;
    if (store === null && visitSalt !== null) return visitSalt;
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    const made = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    if (store === null) visitSalt = made;
    else store.setItem(SALT_KEY, made);
    return made;
  } catch {
    return "";
  }
}

/** cyrb53: a short non-cryptographic digest, enough to tell people apart without keeping their name. */
function digest(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/**
 * The session has no stable id yet: the key is the role and an opaque id of the person (institution and
 * name with this browser's random value), so one person's pins are told from another's on a shared
 * computer and no name is kept.
 */
export function pinsKey(
  person: { role: string; institutionSlug: string | null; displayName: string | null },
  store: Store | null = storage(),
): string {
  return `${PREFIX}${personKey(person, store)}`;
}

/** The role and the opaque id alone: what else this browser keeps per person (the bell's archive) is told apart by it. */
export function personKey(
  person: { role: string; institutionSlug: string | null; displayName: string | null },
  store: Store | null = storage(),
): string {
  const id = digest(`${browserSalt(store)}\n${person.institutionSlug ?? ""}\n${person.displayName ?? ""}`);
  return `${person.role}.${id}`;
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
    if (!Array.isArray(parsed)) return [];
    // POKRET-M05: each place at most once, the first kept, even if a stored list holds one twice.
    const seen = new Set<string>();
    return parsed.filter(isPin).filter((pin) => !seen.has(pin.href) && seen.add(pin.href) !== undefined).slice(0, MAX_PINS);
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

/** On sign-out and when the session ends the pins of every person leave this browser (shared lab computers). */
export function forgetAllPins(store: Store | null = storage()): void {
  forgetPins(store);
}
