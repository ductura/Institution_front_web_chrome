import { describe, expect, it } from "vitest";

import vectors from "../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import { checkFile, photoOf, photoPort, PHOTO_MAX_BYTES, toBase64 } from "./photo";
import { presenceOf, presencePort } from "./presence";

type Vector = { route: string; name: string; response: { status: number; contentType?: string; body?: unknown } };
const vector = (route: string, name: string) => (vectors as unknown as Vector[]).find((v) => v.route === route && v.name === name)!.response;

/** A transport that answers the next call with a vector of the contract and records what was sent. */
function answering(response: Vector["response"], sent: { method?: string; url?: string; body?: string }[] = []): typeof fetch {
  return async (input, init) => {
    sent.push({ method: init?.method, url: String(input), body: typeof init?.body === "string" ? init.body : undefined });
    return new Response(response.status === 204 ? null : JSON.stringify(response.body), { status: response.status, headers: response.contentType === undefined ? {} : { "content-type": response.contentType } });
  };
}
const base = "http://127.0.0.1:1";

describe("stanje (profile.presence)", () => {
  it("čita riječ iz zatvorenog skupa i prazno stanje", async () => {
    expect(await presencePort({ baseUrl: base, fetchImpl: answering(vector("profile.presence.get", "busy")) }).read()).toEqual({ kind: "ready", status: "busy" });
    expect(await presencePort({ baseUrl: base, fetchImpl: answering(vector("profile.presence.get", "none-set")) }).read()).toEqual({ kind: "ready", status: null });
  });
  it("401 je odjava, 503 i pad prijenosa su nedostupno, nikad prazno stanje", async () => {
    expect(await presencePort({ baseUrl: base, fetchImpl: answering(vector("profile.presence.get", "unauthorized")) }).read()).toEqual({ kind: "signedOut" });
    expect(await presencePort({ baseUrl: base, fetchImpl: answering(vector("profile.presence.get", "unavailable")) }).read()).toEqual({ kind: "unavailable" });
    expect(await presencePort({ baseUrl: base, fetchImpl: async () => { throw new Error("down"); } }).read()).toEqual({ kind: "unavailable" });
  });
  it("sprema stanje i šalje točno tijelo ugovora", async () => {
    const sent: { method?: string; url?: string; body?: string }[] = [];
    const saved = await presencePort({ baseUrl: base, fetchImpl: answering(vector("profile.presence.put", "set-away"), sent) }).save("away");
    expect(saved).toEqual({ kind: "saved", status: "away" });
    expect(sent[0]).toMatchObject({ method: "PUT", url: `${base}/api/v1/profile/presence`, body: JSON.stringify({ status: "away" }) });
    expect(await presencePort({ baseUrl: base, fetchImpl: answering(vector("profile.presence.put", "cleared")) }).save(null)).toEqual({ kind: "saved", status: null });
  });
  it("odbijanje i pad su zasebna stanja; krivu riječ u odgovoru ne prikazuje kao stanje", async () => {
    expect(await presencePort({ baseUrl: base, fetchImpl: answering(vector("profile.presence.put", "unauthorized")) }).save("busy")).toEqual({ kind: "signedOut" });
    expect(await presencePort({ baseUrl: base, fetchImpl: answering(vector("profile.presence.put", "unavailable")) }).save("busy")).toEqual({ kind: "unconfirmed" });
    expect(await presencePort({ baseUrl: base, fetchImpl: answering({ status: 200, contentType: "application/json", body: { status: "online" } }) }).save("busy")).toEqual({ kind: "saved", status: "online" });
    expect(presenceOf("offline")).toBeUndefined();
    expect(presenceOf(undefined)).toBeUndefined();
    expect(presenceOf(null)).toBeNull();
  });
});

describe("slika (me.profile-photo)", () => {
  it("provjerava datoteku prije slanja: vrsta i veličina", () => {
    expect(checkFile({ type: "image/png", size: 10 })).toBeNull();
    expect(checkFile({ type: "image/jpeg", size: PHOTO_MAX_BYTES })).toBeNull();
    expect(checkFile({ type: "image/jpeg", size: PHOTO_MAX_BYTES + 1 })).toBe("tooLarge");
    expect(checkFile({ type: "image/svg+xml", size: 10 })).toBe("notAnImage");
    expect(checkFile({ type: "image/gif", size: 10 })).toBe("notAnImage");
    expect(checkFile({ type: "image/png", size: 0 })).toBe("notAnImage");
  });
  it("base64 velike slike radi u dijelovima i vraća iste bajtove", () => {
    const bytes = Uint8Array.from({ length: 70_000 }, (_, i) => i % 251);
    expect(Uint8Array.from(atob(toBase64(bytes)), (c) => c.charCodeAt(0))).toEqual(bytes);
  });
  it("prihvaća samo adresu poslužitelja za sliku", () => {
    expect(photoOf({ url: `/api/v1/me/profile-photo/${"a".repeat(64)}`, updatedAt: "2026-12-01T10:00:00.000Z" })).toMatchObject({ url: `/api/v1/me/profile-photo/${"a".repeat(64)}` });
    expect(photoOf({ url: "https://drugo.example.invalid/x.png", updatedAt: "2026-12-01T10:00:00.000Z" })).toBeUndefined();
    expect(photoOf({ url: "javascript:alert(1)", updatedAt: "x" })).toBeUndefined();
    expect(photoOf(null)).toBeNull();
    expect(photoOf("x")).toBeUndefined();
  });
  it("čita sliku i njezino odsustvo", async () => {
    const read = await photoPort({ baseUrl: base, fetchImpl: answering(vector("me.profile-photo.get", "photo")) }).read();
    expect(read.kind === "ready" && read.photo?.url).toMatch(/^\/api\/v1\/me\/profile-photo\/[0-9a-f]{64}$/);
    expect(await photoPort({ baseUrl: base, fetchImpl: answering(vector("me.profile-photo.get", "no-photo")) }).read()).toEqual({ kind: "ready", photo: null });
    expect(await photoPort({ baseUrl: base, fetchImpl: answering(vector("me.profile-photo.get", "unauthorized")) }).read()).toEqual({ kind: "signedOut" });
    expect(await photoPort({ baseUrl: base, fetchImpl: answering(vector("me.profile-photo.get", "unavailable")) }).read()).toEqual({ kind: "unavailable" });
  });
  it("sprema sliku kao imageBase64; SVG i ne-slika su odbijeni, pad je pad", async () => {
    const sent: { method?: string; url?: string; body?: string }[] = [];
    const saved = await photoPort({ baseUrl: base, fetchImpl: answering(vector("me.profile-photo.put", "png"), sent) }).save("iVBORw0KGgo=");
    expect(saved.kind).toBe("saved");
    expect(sent[0]).toMatchObject({ method: "PUT", url: `${base}/api/v1/me/profile-photo`, body: JSON.stringify({ imageBase64: "iVBORw0KGgo=" }) });
    expect(await photoPort({ baseUrl: base, fetchImpl: answering(vector("me.profile-photo.put", "svg-refused")) }).save("PHN2Zz4=")).toEqual({ kind: "refused" });
    expect(await photoPort({ baseUrl: base, fetchImpl: answering(vector("me.profile-photo.put", "not-an-image")) }).save("aGVsbG8=")).toEqual({ kind: "refused" });
    expect(await photoPort({ baseUrl: base, fetchImpl: answering(vector("me.profile-photo.put", "unavailable")) }).save("iVBORw0KGgo=")).toEqual({ kind: "unconfirmed" });
    expect(await photoPort({ baseUrl: base, fetchImpl: answering(vector("me.profile-photo.put", "unauthorized")) }).save("iVBORw0KGgo=")).toEqual({ kind: "signedOut" });
  });
  it("briše sliku; 401 i 503 nisu uspjeh", async () => {
    const sent: { method?: string; url?: string; body?: string }[] = [];
    expect(await photoPort({ baseUrl: base, fetchImpl: answering(vector("me.profile-photo.delete", "removed"), sent) }).remove()).toEqual({ kind: "removed" });
    expect(sent[0]).toMatchObject({ method: "DELETE", url: `${base}/api/v1/me/profile-photo` });
    expect(await photoPort({ baseUrl: base, fetchImpl: answering(vector("me.profile-photo.delete", "unauthorized")) }).remove()).toEqual({ kind: "signedOut" });
    expect(await photoPort({ baseUrl: base, fetchImpl: answering(vector("me.profile-photo.delete", "unavailable")) }).remove()).toEqual({ kind: "unconfirmed" });
  });
});
