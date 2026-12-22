// POST-WEB-OSOBNO-PORT: the person's own settings (settings.personal.get / settings.personal.patch).
//
// Rule of precedence (Daniel 12. 12. 2026): once signed in, the value the server sends wins. This
// browser keeps a copy only to draw the first frame and to work without the network; the copy is
// the person's, so device-forget removes it at sign-out (only how the app looks stays there).
import { createApi, type ApiOptions } from "./api";
import { PERSONAL_CACHE_KEY } from "./device-forget";

export { PERSONAL_CACHE_KEY };

export type PersonalValue = boolean | number | string;
export type PersonalSource = "personal" | "institution" | "default";
export type PersonalBound = { readonly locked: true } | { readonly min?: number; readonly max?: number } | null;

/** One effective value of the contract: what holds for the person and where it comes from. */
export type PersonalSetting = {
  readonly key: string;
  readonly value: PersonalValue;
  readonly source: PersonalSource;
  readonly bound: PersonalBound;
  readonly updatedAt: string | null;
};

/** A change to send: a value, or null to go back to what the institution or the default says. */
export type PersonalChange = { readonly key: string; readonly value: PersonalValue | null };

export type PersonalRead =
  | { readonly kind: "ready"; readonly values: readonly PersonalSetting[] }
  | { readonly kind: "signedOut" | "unavailable" };
export type PersonalSave =
  | { readonly kind: "saved"; readonly values: readonly PersonalSetting[]; readonly changed: readonly string[] }
  // refused: the server will not take this value (422 invalid_input, 409 bound_crossed); failed: anything else.
  | { readonly kind: "signedOut" | "refused" | "failed" };

/** The two calls, so the hook and its tests can be handed a stand-in. */
export type PersonalSettingsPort = {
  readonly read: () => Promise<PersonalRead>;
  readonly save: (changes: readonly PersonalChange[]) => Promise<PersonalSave>;
};

const KEY = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/;
const SOURCES: readonly PersonalSource[] = ["personal", "institution", "default"];

export function isPersonalKey(key: unknown): key is string {
  return typeof key === "string" && key.length <= 64 && KEY.test(key);
}

function isValue(value: unknown): value is PersonalValue {
  return typeof value === "boolean" || (typeof value === "number" && Number.isInteger(value)) || (typeof value === "string" && value.length <= 256);
}

function boundOf(bound: unknown): PersonalBound | undefined {
  if (bound === null) return null;
  if (typeof bound !== "object" || Array.isArray(bound)) return undefined;
  const b = bound as Record<string, unknown>;
  if (b.locked === true) return { locked: true };
  const out: { min?: number; max?: number } = {};
  for (const side of ["min", "max"] as const) {
    if (b[side] === undefined) continue;
    if (typeof b[side] !== "number") return undefined;
    out[side] = b[side];
  }
  return out;
}

/** One entry of a body, else undefined: a row the contract does not declare is never shown as a setting. */
export function settingOf(row: unknown): PersonalSetting | undefined {
  if (typeof row !== "object" || row === null) return undefined;
  const r = row as Record<string, unknown>;
  const bound = boundOf(r.bound);
  if (!isPersonalKey(r.key) || !isValue(r.value) || !SOURCES.includes(r.source as PersonalSource) || bound === undefined) return undefined;
  if (r.updatedAt !== null && typeof r.updatedAt !== "string") return undefined;
  return { key: r.key, value: r.value, source: r.source as PersonalSource, bound, updatedAt: r.updatedAt };
}

function settingsOf(rows: unknown): PersonalSetting[] | undefined {
  if (!Array.isArray(rows)) return undefined;
  const out: PersonalSetting[] = [];
  for (const row of rows) {
    const setting = settingOf(row);
    if (setting === undefined) return undefined;
    out.push(setting);
  }
  return out;
}

/** The real port: only through the shared client. A transport failure or an undeclared body is never an empty list. */
export function personalSettingsPort(options?: ApiOptions): PersonalSettingsPort {
  return {
    async read() {
      try {
        const answer = await createApi(options)("settings.personal.get", { params: undefined, query: undefined, body: undefined });
        if (answer.ok) {
          const values = settingsOf(answer.body.values);
          return values === undefined ? { kind: "unavailable" } : { kind: "ready", values };
        }
        return answer.status === 401 ? { kind: "signedOut" } : { kind: "unavailable" };
      } catch {
        return { kind: "unavailable" };
      }
    },
    async save(changes) {
      if (changes.length === 0 || changes.length > 32) return { kind: "refused" };
      try {
        const body = { values: changes.map((change) => ({ key: change.key, value: change.value })) };
        const answer = await createApi(options)("settings.personal.patch", { params: undefined, query: undefined, body });
        if (answer.ok) {
          const values = settingsOf(answer.body.values);
          const changed = answer.body.changed;
          if (values === undefined || !Array.isArray(changed) || !changed.every(isPersonalKey)) return { kind: "failed" };
          return { kind: "saved", values, changed };
        }
        if (answer.status === 401) return { kind: "signedOut" };
        return answer.status === 422 || answer.status === 409 ? { kind: "refused" } : { kind: "failed" };
      } catch {
        return { kind: "failed" };
      }
    },
  };
}

type CacheStore = Pick<Storage, "getItem" | "setItem">;

/** The copy kept in `store`, or an empty list when there is none or it is not one this code wrote. */
export function readPersonalCache(store: CacheStore | null): PersonalSetting[] {
  if (store === null) return [];
  try {
    const raw = store.getItem(PERSONAL_CACHE_KEY);
    return raw === null ? [] : (settingsOf(JSON.parse(raw)) ?? []);
  } catch {
    return [];
  }
}

/** Writes the copy; a storage that refuses leaves the old copy (the server's value still wins next time). */
export function writePersonalCache(store: CacheStore | null, values: readonly PersonalSetting[]): void {
  if (store === null) return;
  try {
    store.setItem(PERSONAL_CACHE_KEY, JSON.stringify(values));
  } catch {
    // Nothing more to do.
  }
}
