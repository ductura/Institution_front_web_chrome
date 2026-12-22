import { describe, expect, it, vi } from "vitest";

import { fromBase64Url, toBase64Url } from "./encode";
import { securityKeyMessages } from "./messages.hr";
import { confirmWithKey, registerKey, type Credentials } from "./read";

const baseUrl = "https://ductura.example.invalid";
const challenge = "A".repeat(43);
const handle = "B".repeat(22);
const bytes = (...n: number[]) => new Uint8Array(n).buffer;
const registration = { challenge, rpId: "ductura.example.invalid", timeoutMs: 60000, purpose: "registration", userHandle: handle };
const assertion = (allowCredentials: string[]) => ({ challenge, rpId: "ductura.example.invalid", timeoutMs: 60000, purpose: "assertion", allowCredentials });

function server(first: Response, second: Response = new Response(null, { status: 204 })) {
  const seen: { url: string; body: unknown }[] = [];
  const queue = [first, second];
  const fetchImpl: typeof fetch = async (input, init) => {
    seen.push({ url: new URL(String(input)).pathname, body: init?.body === undefined ? undefined : JSON.parse(String(init.body)) });
    return queue.shift() ?? new Response(null, { status: 500 });
  };
  return { fetchImpl, seen };
}
const created = { rawId: bytes(1, 2, 3), response: { clientDataJSON: bytes(4, 5), getAuthenticatorData: () => bytes(6, 7) } };
const got = { rawId: bytes(1, 2, 3), response: { clientDataJSON: bytes(4, 5), authenticatorData: bytes(6, 7), signature: bytes(8, 9) } };
const credentials = (over: Partial<Record<"create" | "get", unknown>> = {}) => ({ create: vi.fn(async () => created), get: vi.fn(async () => got), ...over }) as unknown as Credentials;

describe("base64url", () => {
  it("vraća iste bajtove i odbija znakove izvan abecede", () => {
    expect(toBase64Url(bytes(251, 255, 254))).toBe("-__-");
    expect([...fromBase64Url("-__-")]).toEqual([251, 255, 254]);
    expect(() => fromBase64Url("a+b/")).toThrow();
  });
});

describe("registracija ključa", () => {
  it("šalje samo ono što je ugovor imenovao, nakon izazova poslužitelja", async () => {
    const { fetchImpl, seen } = server(Response.json(registration));
    const store = credentials();
    await expect(registerKey({ baseUrl, fetchImpl, credentials: store })).resolves.toEqual({ kind: "done" });
    expect(seen.map((s) => s.url)).toEqual(["/api/v1/auth/webauthn/challenge", "/api/v1/auth/webauthn/registration"]);
    expect(seen[0]?.body).toEqual({ purpose: "registration" });
    expect(seen[1]?.body).toEqual({ credentialId: toBase64Url(bytes(1, 2, 3)), clientDataJSON: toBase64Url(bytes(4, 5)), authenticatorData: toBase64Url(bytes(6, 7)) });
  });

  it("dijalog preglednika dobiva ime računa iz teksta stranice, bez uloge i osobnih podataka", async () => {
    const { fetchImpl } = server(Response.json(registration));
    const store = credentials();
    await registerKey({ baseUrl, fetchImpl, credentials: store });
    const options = (store.create as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as { publicKey: PublicKeyCredentialCreationOptions };
    const { id, ...shown } = options.publicKey.user;
    expect(shown).toEqual({ name: "Vaš račun", displayName: "Vaš račun" });
    expect(securityKeyMessages.registerBody).toContain("s vašim računom");
    expect(id).toEqual(fromBase64Url(handle));
  });

  it("bez podrške preglednika ne zove poslužitelj", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const none = vi.spyOn(globalThis, "navigator", "get").mockReturnValue({} as Navigator);
    await expect(registerKey({ baseUrl, fetchImpl })).resolves.toEqual({ kind: "unsupported" });
    none.mockRestore();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("prekid korisnika ne šalje ništa poslužitelju", async () => {
    const { fetchImpl, seen } = server(Response.json(registration));
    const store = credentials({ create: vi.fn(async () => { throw new DOMException("no", "NotAllowedError"); }) });
    await expect(registerKey({ baseUrl, fetchImpl, credentials: store })).resolves.toEqual({ kind: "cancelled" });
    expect(seen).toHaveLength(1);
  });

  it.each([
    [401, "unauthorized", "signed-out"], [403, "forbidden", "forbidden"], [403, "origin_mismatch", "refused"], [403, "x", "refused"],
    [409, "conflict", "already"], [422, "invalid_input", "rejected"], [503, "unavailable", "unconfirmed"],
  ] as const)("odgovor %s %s na završetku je '%s', a ne uspjeh", async (status, code, kind) => {
    const { fetchImpl } = server(Response.json(registration), Response.json({ code }, { status }));
    await expect(registerKey({ baseUrl, fetchImpl, credentials: credentials() })).resolves.toEqual({ kind });
  });

  it("izgubljen odgovor na završetku nije potvrđen, a nedostupan izazov ništa ne šalje", async () => {
    const lost: typeof fetch = async (input) => {
      if (String(input).endsWith("/challenge")) return Response.json(registration);
      throw new TypeError("offline");
    };
    await expect(registerKey({ baseUrl, fetchImpl: lost, credentials: credentials() })).resolves.toEqual({ kind: "unconfirmed" });
    const { fetchImpl, seen } = server(Response.json({ code: "x" }, { status: 503 }));
    await expect(registerKey({ baseUrl, fetchImpl, credentials: credentials() })).resolves.toEqual({ kind: "unavailable" });
    expect(seen).toHaveLength(1);
  });

  it("izazov druge vrste nije izazov za registraciju", async () => {
    const { fetchImpl } = server(Response.json(assertion(["x"])));
    await expect(registerKey({ baseUrl, fetchImpl, credentials: credentials() })).resolves.toEqual({ kind: "unavailable" });
  });
});

describe("potvrda ključem", () => {
  it("bez dodanog ključa kaže to, a ne otvara dijalog preglednika", async () => {
    const { fetchImpl } = server(Response.json(assertion([])));
    const store = credentials();
    await expect(confirmWithKey({ baseUrl, fetchImpl, credentials: store })).resolves.toEqual({ kind: "no-key" });
    expect(store.get).not.toHaveBeenCalled();
  });

  it("šalje potpis i traži samo dopuštene ključeve", async () => {
    const { fetchImpl, seen } = server(Response.json(assertion([toBase64Url(bytes(1, 2, 3))])));
    const store = credentials();
    await expect(confirmWithKey({ baseUrl, fetchImpl, credentials: store })).resolves.toEqual({ kind: "done" });
    expect(seen[1]?.body).toEqual({ credentialId: toBase64Url(bytes(1, 2, 3)), clientDataJSON: toBase64Url(bytes(4, 5)), authenticatorData: toBase64Url(bytes(6, 7)), signature: toBase64Url(bytes(8, 9)) });
    const options = (store.get as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as { publicKey: { allowCredentials: unknown[]; userVerification: string } };
    expect(options.publicKey.allowCredentials).toHaveLength(1);
    expect(options.publicKey.userVerification).toBe("required");
  });

  it("409 brojača je 'replay', 400 neispravnog izazova je 'replay', ostalo odbijanje", async () => {
    const allowed = Response.json(assertion([toBase64Url(bytes(1))]));
    const run = (second: Response) => confirmWithKey({ baseUrl, credentials: credentials(), fetchImpl: server(allowed.clone(), second).fetchImpl });
    await expect(run(Response.json({ code: "counter_not_increased" }, { status: 409 }))).resolves.toEqual({ kind: "replay" });
    await expect(run(Response.json({ code: "challenge_invalid" }, { status: 400 }))).resolves.toEqual({ kind: "replay" });
    await expect(run(Response.json({ code: "ceremony_invalid" }, { status: 400 }))).resolves.toEqual({ kind: "rejected" });
  });

  it.each([
    [401, "unauthorized", "signed-out"], [403, "origin_missing", "refused"], [403, "cross_site", "refused"],
  ] as const)("odgovor %s %s na izazov je '%s' i ne otvara dijalog preglednika", async (status, code, kind) => {
    const { fetchImpl, seen } = server(Response.json({ code }, { status }));
    const store = credentials();
    await expect(confirmWithKey({ baseUrl, fetchImpl, credentials: store })).resolves.toEqual({ kind });
    expect(store.get).not.toHaveBeenCalled();
    expect(seen).toHaveLength(1);
  });

  it("403 za tuđi ili opozvan ključ je 'forbidden', a ne odjavljena sesija", async () => {
    const { fetchImpl } = server(Response.json(assertion([toBase64Url(bytes(1, 2, 3))])), Response.json({ code: "forbidden" }, { status: 403 }));
    await expect(confirmWithKey({ baseUrl, fetchImpl, credentials: credentials() })).resolves.toEqual({ kind: "forbidden" });
  });
});
