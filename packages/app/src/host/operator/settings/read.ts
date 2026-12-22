import { createApi, type ApiOptions, type ApiResult } from "@/client/api";

const CATALOGUE = "settings.catalogue.get";
const VALUES = "settings.values.get";
const SAVE = "settings.values.put";
const APP_ADMIN = "app-admin.me.get";
/** The right of permissions table v2 that lets an account write the network and security level (ARH-S5). */
const NETWORK_RIGHT = "change_network_security_settings";

export type Catalogue = Extract<ApiResult<typeof CATALOGUE>, { ok: true }>["body"];
export type LevelValues = Extract<ApiResult<typeof VALUES>, { ok: true }>["body"];
export type SettingValue = LevelValues["values"][number]["value"];
export type SettingBound = LevelValues["values"][number]["bound"];

/** The levels the settings page shows: the caller's own, the institution's (its administrator only) and the network and security level. */
export const OWN_LEVEL = "personal" as const;
export const INSTITUTION_LEVEL = "institution" as const;
export const NETWORK_LEVEL = "network_security" as const;
export type ShownLevel = typeof OWN_LEVEL | typeof INSTITUTION_LEVEL | typeof NETWORK_LEVEL;

/** A level the server answers 404 for is not the caller's (C-23): shown as "not yours", never as empty. */
export type LevelRead = { kind: "ready"; data: LevelValues } | { kind: "denied" } | { kind: "unavailable" };
/** Whether the caller may write the network and security level; "unknown" when the server did not say. */
export type NetworkWrite = "yes" | "no" | "unknown";
/** `institution` is null when the page did not ask for that level (the caller is not the institution's administrator). */
export type SettingsData = { catalogue: Catalogue; own: LevelRead; institution: LevelRead | null; network: LevelRead; networkWrite: NetworkWrite };
type SettingsRead = { kind: "ready"; data: SettingsData } | { kind: "unavailable" };
export type SettingsState = SettingsRead | { kind: "loading" };

const none = { params: undefined, body: undefined } as const;

async function readLevel(call: ReturnType<typeof createApi>, level: ShownLevel): Promise<LevelRead> {
  const result = await call(VALUES, { ...none, query: { level } });
  if (result.ok) return result.body.level === level ? { kind: "ready", data: result.body } : { kind: "unavailable" };
  return result.status === 404 ? { kind: "denied" } : { kind: "unavailable" };
}

/**
 * Only the application administrator writes the network and security level (ARH-S5). The session names no such
 * account kind, so the account asks for its own standing; 403 is the answer of every other account.
 */
async function readNetworkWrite(call: ReturnType<typeof createApi>): Promise<NetworkWrite> {
  const result = await call(APP_ADMIN, { ...none, query: {} });
  if (result.ok) return result.body.rights.some(({ action, scope }) => action === NETWORK_RIGHT && scope === "all") ? "yes" : "no";
  return result.status === 403 ? "no" : "unknown";
}

/**
 * MI-POSTAVKE: one read of the catalogue and of the levels through the shared client. The catalogue is
 * needed to show anything, so without it the whole page is "unavailable"; a level the server refuses is shown
 * as refused on its own card, the others still show. `withInstitution` asks for the institution's level too.
 */
export async function readSettings(options?: ApiOptions, withInstitution = false): Promise<SettingsRead> {
  try {
    const call = createApi(options);
    const [catalogue, own, institution, network, networkWrite] = await Promise.all([
      call(CATALOGUE, { ...none, query: undefined }),
      readLevel(call, OWN_LEVEL),
      withInstitution ? readLevel(call, INSTITUTION_LEVEL) : null,
      readLevel(call, NETWORK_LEVEL),
      readNetworkWrite(call),
    ]);
    if (!catalogue.ok) return { kind: "unavailable" };
    return { kind: "ready", data: { catalogue: catalogue.body, own, institution, network, networkWrite } };
  } catch {
    return { kind: "unavailable" };
  }
}

export type SaveResult =
  | { kind: "saved"; changed: boolean }
  | { kind: "denied" }
  | { kind: "bound" }
  | { kind: "invalid" }
  /** The request left and no readable answer came back: the server may have saved the value or not. */
  | { kind: "unconfirmed" }
  | { kind: "unavailable" };

/**
 * Sets one key at one level. `value` null with no bound removes the row (the level above or the default holds
 * again). The row's own bound is sent back unchanged: this page never sets or lifts a bound.
 */
export async function saveSetting(
  level: ShownLevel,
  key: string,
  value: SettingValue,
  bound: SettingBound,
  options?: ApiOptions,
): Promise<SaveResult> {
  const locked = bound !== null && "locked" in bound;
  const min = bound !== null && "min" in bound && bound.min !== undefined ? bound.min : null;
  const max = bound !== null && "max" in bound && bound.max !== undefined ? bound.max : null;
  try {
    const result = await createApi(options)(SAVE, {
      params: undefined,
      query: undefined,
      body: { level, course: null, key, value, locked, min, max },
    });
    if (result.ok) return { kind: "saved", changed: result.body.changed };
    // 403 here is the mutation guard (origin), not a refusal of the level: shown as "unavailable".
    if (result.status === 404) return { kind: "denied" };
    if (result.status === 409) return { kind: "bound" };
    if (result.status === 422) return { kind: "invalid" };
    // A failed server or a success that could not be read says nothing about the value; status 0 was never sent.
    if (result.status >= 500 || (result.status >= 200 && result.status < 300)) return { kind: "unconfirmed" };
  } catch {
    return { kind: "unconfirmed" };
  }
  return { kind: "unavailable" };
}
