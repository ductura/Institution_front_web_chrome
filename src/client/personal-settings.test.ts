import { describe, expect, it } from "vitest";

import { claimDevice, isKept } from "./device-forget";
import vectors from "./migration-contract-vectors.generated.json" with { type: "json" };
import {
  PERSONAL_CACHE_KEY,
  personalSettingsPort,
  readPersonalCache,
  settingOf,
  writePersonalCache,
  type PersonalSetting,
} from "./personal-settings";

type Vector = { route: string; name: string; response: { status: number; contentType?: string; body?: unknown } };
const vector = (route: string, name: string) => (vectors as unknown as Vector[]).find((v) => v.route === route && v.name === name)!.response;
const body = (route: string, name: string) => vector(route, name).body as { values: PersonalSetting[]; changed?: string[] };

type Sent = { method?: string; url?: string; body?: string };
function answering(response: Vector["response"], sent: Sent[] = []): typeof fetch {
  return async (input, init) => {
    sent.push({ method: init?.method, url: String(input), body: typeof init?.body === "string" ? init.body : undefined });
    return new Response(JSON.stringify(response.body), { status: response.status, headers: response.contentType === undefined ? {} : { "content-type": response.contentType } });
  };
}
const base = "http://127.0.0.1:1";
const port = (response: Vector["response"], sent?: Sent[]) => personalSettingsPort({ baseUrl: base, fetchImpl: answering(response, sent) });

describe("čitanje (settings.personal.get)", () => {
  it("vraća vrijednosti, izvor i granicu točno kako ih šalje poslužitelj", async () => {
    expect(await port(vector("settings.personal.get", "own-row")).read()).toEqual({ kind: "ready", values: body("settings.personal.get", "own-row").values });
  });
  it("401 je odjava; 503, pad prijenosa i neopisano tijelo su nedostupno, nikad prazan popis", async () => {
    expect(await port(vector("settings.personal.get", "signed-out")).read()).toEqual({ kind: "signedOut" });
    expect(await port(vector("settings.personal.get", "unavailable")).read()).toEqual({ kind: "unavailable" });
    expect(await personalSettingsPort({ baseUrl: base, fetchImpl: async () => { throw new Error("down"); } }).read()).toEqual({ kind: "unavailable" });
    const odd = { status: 200, contentType: "application/json", body: { values: [{ key: "Krivi ključ", value: 1, source: "personal", bound: null, updatedAt: null }] } };
    expect(await port(odd).read()).toEqual({ kind: "unavailable" });
  });
});

describe("spremanje (settings.personal.patch)", () => {
  it("šalje točno tijelo ugovora i vraća što je poslužitelj zadržao", async () => {
    const sent: Sent[] = [];
    const saved = await port(vector("settings.personal.patch", "saved"), sent).save([{ key: "display.reduced_motion", value: true }]);
    expect(saved).toEqual({ kind: "saved", values: body("settings.personal.patch", "saved").values, changed: body("settings.personal.patch", "saved").changed });
    expect(sent[0]).toMatchObject({ method: "PATCH", url: `${base}/api/v1/settings/personal`, body: JSON.stringify({ values: [{ key: "display.reduced_motion", value: true }] }) });
  });
  it("null vraća na zadano; prazna promjena ne ide na mrežu", async () => {
    const sent: Sent[] = [];
    expect((await port(vector("settings.personal.patch", "removed"), sent).save([{ key: "notifications.email", value: null }])).kind).toBe("saved");
    expect(sent[0]?.body).toBe(JSON.stringify({ values: [{ key: "notifications.email", value: null }] }));
    const none: Sent[] = [];
    expect(await port(vector("settings.personal.patch", "saved"), none).save([])).toEqual({ kind: "refused" });
    expect(none).toEqual([]);
  });
  it("odbijanje (409, 422), odjava i pad su zasebna stanja", async () => {
    const change = [{ key: "notifications.email", value: false }];
    expect(await port(vector("settings.personal.patch", "bound-crossed")).save(change)).toEqual({ kind: "refused" });
    expect(await port(vector("settings.personal.patch", "not-personal-key")).save(change)).toEqual({ kind: "refused" });
    expect(await port(vector("settings.personal.patch", "unauthorized")).save(change)).toEqual({ kind: "signedOut" });
    expect(await port(vector("settings.personal.patch", "unavailable")).save(change)).toEqual({ kind: "failed" });
    expect(await port(vector("settings.personal.patch", "origin-missing")).save(change)).toEqual({ kind: "failed" });
  });
});

describe("redak i predmemorija", () => {
  it("prihvaća samo retke ugovora", () => {
    const good = { key: "display.reduced_motion", value: 3, source: "institution", bound: { min: 1, max: 5 }, updatedAt: null };
    expect(settingOf(good)).toEqual(good);
    expect(settingOf({ ...good, bound: { locked: true } })?.bound).toEqual({ locked: true });
    expect(settingOf({ ...good, source: "drugo" })).toBeUndefined();
    expect(settingOf({ ...good, value: 1.5 })).toBeUndefined();
    expect(settingOf({ ...good, value: "x".repeat(257) })).toBeUndefined();
    expect(settingOf({ ...good, key: "a".repeat(65) })).toBeUndefined();
  });
  it("kopija preglednika čuva zadnji odgovor; kriva kopija je prazna", () => {
    const store = new Map<string, string>();
    const local = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    const values = body("settings.personal.get", "own-row").values;
    writePersonalCache(local, values);
    expect(readPersonalCache(local)).toEqual(values);
    store.set(PERSONAL_CACHE_KEY, "{nije json");
    expect(readPersonalCache(local)).toEqual([]);
    expect(readPersonalCache(null)).toEqual([]);
    expect(() => writePersonalCache({ getItem: () => null, setItem: () => { throw new Error("pun"); } }, values)).not.toThrow();
  });
  it("kopija je osobna: odjava je briše (device-forget čuva samo prikaz)", () => {
    expect(isKept(PERSONAL_CACHE_KEY)).toBe(false);
  });
  it("druga osoba na pregledniku zatvorenom bez odjave ne vidi tuđu kopiju; ista osoba je zadržava", () => {
    const a = "a".repeat(64);
    const b = "b".repeat(64);
    const map = new Map<string, string>();
    const local = {
      get length() { return map.size; },
      key: (i: number) => [...map.keys()][i] ?? null,
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
    };
    expect(claimDevice(a, local)).toBe(true);
    map.set(PERSONAL_CACHE_KEY, "[]");
    expect(claimDevice(a, local)).toBe(true);
    expect(map.has(PERSONAL_CACHE_KEY)).toBe(true);
    expect(claimDevice(b, local)).toBe(true);
    expect(map.has(PERSONAL_CACHE_KEY)).toBe(false);
  });
});
