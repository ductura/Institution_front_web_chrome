// ED-14 (NF2-P7): "Brzi izvor" over the server. Only the identifier is sent; each answer of
// `sources.lookup.post` becomes one state the student can act on.
import { afterEach, describe, expect, it, vi } from "vitest";

import type { createApi } from "@/client/api";

import { LookupInvalid, LookupOffline, lookupSource } from "./lookup";
import { quickSourceHr as t } from "./messages.hr";
import { createSourceLookup, createSourceSearch, draftOf } from "./server-lookup";

type Call = ReturnType<typeof createApi>;

function fakeCall(reply: () => unknown) {
  const sent: unknown[] = [];
  const call = (async (id: string, input: unknown) => {
    sent.push({ id, input });
    return reply();
  }) as unknown as Call;
  return { call, sent };
}

const article = {
  type: "article" as const, title: "Izmišljeni članak o čitanju naglas",
  authors: [{ name: "Horvat, Ivana", family: "Horvat", given: "Ivana" }],
  year: 2021, journal: "Izmišljeni časopis", volume: "12", issue: "3", pages: "45-60",
};

afterEach(() => vi.unstubAllGlobals());

describe("createSourceLookup", () => {
  it("sends only the normalised identifier and fills the form from the record", async () => {
    const { call, sent } = fakeCall(() => ({ ok: true, status: 200, body: { source: article } }));
    const outcome = await lookupSource("https://doi.org/10.1234/izmisljeno.2026.7", createSourceLookup(call));
    expect(sent).toEqual([{ id: "sources.lookup.post", input: { params: undefined, query: undefined, body: { kind: "doi", identifier: "10.1234/izmisljeno.2026.7" } } }]);
    expect(outcome).toEqual({ state: "found", draft: draftOf(article) });
    expect(draftOf(article)).toMatchObject({ type: "article", journal: "Izmišljeni časopis", volume: "12", authors: [{ kind: "person", family: "Horvat", given: "Ivana" }] });
  });

  it("maps null to not found, 422 to invalid, 503 and 408 to unavailable, a rejected request to offline", async () => {
    const run = (reply: () => unknown) => lookupSource("978-0-306-40615-7", createSourceLookup(fakeCall(reply).call));
    expect(await run(() => ({ ok: true, status: 200, body: { source: null } }))).toEqual({ state: "not_found" });
    expect(await run(() => ({ ok: false, status: 422, code: "invalid_input" }))).toEqual({ state: "invalid" });
    expect(await run(() => ({ ok: false, status: 503, code: "unavailable" }))).toEqual({ state: "unavailable" });
    expect(await run(() => ({ ok: false, status: 408, code: "timeout" }))).toEqual({ state: "unavailable" });
    expect(await run(() => { throw new TypeError("Failed to fetch"); })).toEqual({ state: "offline" });
    expect(await run(() => ({ ok: false, status: 500, code: "internal" }))).toEqual({ state: "failed" });
  });

  it("names people without family and given parts; a record without a type opens as a book", () => {
    expect(draftOf({ type: null, title: "Izmišljena knjiga", authors: [{ name: "Petar Novak" }, { name: "Platon" }], publisher: "Izmišljeni nakladnik" }))
      .toEqual({ type: "book", title: "Izmišljena knjiga", year: undefined, place: "", publisher: "Izmišljeni nakladnik",
        authors: [{ kind: "person", family: "Novak", given: "Petar" }, { kind: "person", family: "Platon", given: "" }] });
  });
});

describe("createSourceSearch (title search)", () => {
  const run = (input: string, reply: () => unknown) => {
    const { call, sent } = fakeCall(reply);
    return lookupSource(input, createSourceLookup(call), createSourceSearch(call)).then((outcome) => ({ outcome, sent }));
  };
  const hit = (title: string, doi?: string) => ({ source: { ...article, title }, ...(doi ? { doi } : {}) });

  it("sends only the typed query; one result fills the form, several are offered", async () => {
    const one = await run("  izmišljeni   članak ", () => ({ ok: true, status: 200, body: { results: [hit("Prvi")] } }));
    expect(one.sent).toEqual([{ id: "sources.search.post", input: { params: undefined, query: undefined, body: { query: "izmišljeni članak" } } }]);
    expect(one.outcome).toMatchObject({ state: "found", draft: { title: "Prvi" } });
    const many = await run("izmišljeni članak", () => ({ ok: true, status: 200, body: { results: [hit("Prvi", "10.1234/a"), hit("Drugi")] } }));
    expect(many.outcome).toMatchObject({ state: "results", hits: [{ doi: "10.1234/a", draft: { title: "Prvi" } }, { draft: { title: "Drugi" } }] });
    expect((await run("izmišljeni članak", () => ({ ok: true, status: 200, body: { results: [] } }))).outcome).toEqual({ state: "not_found" });
  });

  it("maps 429 to limited, 503 to unavailable, a rejected request to offline", async () => {
    expect((await run("izmišljeni članak", () => ({ ok: false, status: 429, code: "too_many_requests" }))).outcome).toEqual({ state: "limited" });
    expect((await run("izmišljeni članak", () => ({ ok: false, status: 503, code: "unavailable" }))).outcome).toEqual({ state: "unavailable" });
    expect((await run("izmišljeni članak", () => { throw new TypeError("Failed to fetch"); })).outcome).toEqual({ state: "offline" });
  });

  it("does not search for too short or too long text, and an identifier still uses the lookup", async () => {
    const short = await run("ab", () => ({ ok: true, status: 200, body: { results: [] } }));
    expect(short).toEqual({ outcome: { state: "invalid" }, sent: [] });
    expect((await run("x".repeat(301), () => ({ ok: true, status: 200, body: { results: [] } }))).outcome).toEqual({ state: "invalid" });
    const doi = await run("10.1234/izmisljeno.2026.7", () => ({ ok: true, status: 200, body: { source: article } }));
    expect(doi.sent.map((s) => (s as { id: string }).id)).toEqual(["sources.lookup.post"]);
  });

  it("without a search a title stays invalid", async () => {
    expect(await lookupSource("izmišljeni članak", async () => ({ status: "not_found" }))).toEqual({ state: "invalid" });
    expect(t.limited).toBe("Previše pretraga zaredom. Pokušajte ponovno za nekoliko trenutaka.");
  });
});

describe("lookupSource states", () => {
  it("knows it is offline before asking and sends nothing", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    let calls = 0;
    expect(await lookupSource("10.1000/x.1", async () => { calls += 1; return { status: "not_found" }; })).toEqual({ state: "offline" });
    expect(calls).toBe(0);
  });

  it("maps the refusal and the missing network thrown by a lookup", async () => {
    expect(await lookupSource("10.1000/x.1", async () => { throw new LookupInvalid("invalid_input"); })).toEqual({ state: "invalid" });
    expect(await lookupSource("10.1000/x.1", async () => { throw new LookupOffline("network"); })).toEqual({ state: "offline" });
  });

  it("has a text for every state", () => {
    expect({ invalid: t.invalid, not_found: t.notFound, unavailable: t.unavailable, offline: t.offline, failed: t.failed }).toEqual({
      invalid: "Upišite DOI (npr. 10.1234/…) ili ISBN.",
      not_found: "Izvor nije pronađen, unesite ga ručno.",
      unavailable: "Dohvat podataka trenutačno nije dostupan. Izvor možete unijeti ručno.",
      offline: "Dohvat traži vezu s mrežom. Izvor možete unijeti ručno.",
      failed: "Dohvat podataka nije uspio. Pokušajte ponovno ili unesite izvor ručno.",
    });
  });
});
