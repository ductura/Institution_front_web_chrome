import { createApi, type ApiOptions, type ApiResult } from "@/client/api";

const CATALOGUE = "settings.catalogue.get";
const VALUES = "settings.values.get";
const SAVE = "settings.values.put";

export type Catalogue = Extract<ApiResult<typeof CATALOGUE>, { ok: true }>["body"];
export type LevelValues = Extract<ApiResult<typeof VALUES>, { ok: true }>["body"];
export type SettingValue = LevelValues["values"][number]["value"];
export type SettingBound = LevelValues["values"][number]["bound"];

/** The two levels the network engineer's settings page shows: their own and the network and security level (permissions.ts). */
export const OWN_LEVEL = "personal" as const;
export const NETWORK_LEVEL = "network_security" as const;
export type ShownLevel = typeof OWN_LEVEL | typeof NETWORK_LEVEL;

/** A level the server answers 404 for is not the caller's (C-23): shown as "not yours", never as empty. */
export type LevelRead = { kind: "ready"; data: LevelValues } | { kind: "denied" } | { kind: "unavailable" };
export type SettingsData = { catalogue: Catalogue; own: LevelRead; network: LevelRead };
type SettingsRead = { kind: "ready"; data: SettingsData } | { kind: "unavailable" };
export type SettingsState = SettingsRead | { kind: "loading" };

const none = { params: undefined, body: undefined } as const;

async function readLevel(call: ReturnType<typeof createApi>, level: ShownLevel): Promise<LevelRead> {
  const result = await call(VALUES, { ...none, query: { level } });
  if (result.ok) return result.body.level === level ? { kind: "ready", data: result.body } : { kind: "unavailable" };
  return result.status === 404 ? { kind: "denied" } : { kind: "unavailable" };
}

/**
 * MI-POSTAVKE: one read of the catalogue and of the two levels through the shared client. The catalogue is
 * needed to show anything, so without it the whole page is "unavailable"; a level the server refuses is shown
 * as refused on its own card, the other level still shows.
 */
export async function readSettings(options?: ApiOptions): Promise<SettingsRead> {
  try {
    const call = createApi(options);
    const [catalogue, own, network] = await Promise.all([
      call(CATALOGUE, { ...none, query: undefined }),
      readLevel(call, OWN_LEVEL),
      readLevel(call, NETWORK_LEVEL),
    ]);
    if (!catalogue.ok) return { kind: "unavailable" };
    return { kind: "ready", data: { catalogue: catalogue.body, own, network } };
  } catch {
    return { kind: "unavailable" };
  }
}

export type SaveResult =
  | { kind: "saved"; changed: boolean }
  | { kind: "denied" }
  | { kind: "bound" }
  | { kind: "invalid" }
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
  } catch {
    return { kind: "unavailable" };
  }
  return { kind: "unavailable" };
}
