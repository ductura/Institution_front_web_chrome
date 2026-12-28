// PODUDARNOST: the reads of the similarity check over a stand-in transport, and the two addresses the page links to.
import { describe, expect, it, vi } from "vitest";

import { excludeSimilaritySource, readSimilarity, restoreSimilaritySource, similarityCopyHref, sourceAddress, startSimilarity } from "./work-similarity";
import vectors from "./migration-contract-vectors.generated.json" with { type: "json" };

type Vector = { route: string; name: string; response: { status: number; body?: unknown; headers?: Record<string, string> } };
const of = (route: string) => (vectors as unknown as Vector[]).filter((vector) => vector.route === route);
const options = (response: Vector["response"]) => ({
  baseUrl: "https://ductura.example.invalid",
  fetchImpl: vi.fn(async () => new Response(response.body === undefined ? null : JSON.stringify(response.body), {
    status: response.status, headers: { ...(response.body === undefined ? {} : { "content-type": "application/json" }), ...response.headers },
  })) as unknown as typeof fetch,
});

describe("work-similarity", () => {
  it("reads every agreed answer of the server", async () => {
    const good = of("work.similarity.get").filter(({ response }) => response.status === 200);
    expect(good.length).toBeGreaterThanOrEqual(5);
    for (const { response } of good) expect(await readSimilarity("rad-1", options(response))).toEqual({ kind: "ready", value: response.body });
  });
  it("keeps the failures apart and never throws", async () => {
    const answer = (status: number, error: string) => options({ status, body: { error, requestId: "r-1" } });
    expect(await readSimilarity("rad-1", answer(401, "unauthorized"))).toEqual({ kind: "signedOut" });
    expect(await readSimilarity("rad-1", answer(404, "not_found"))).toEqual({ kind: "notFound" });
    expect(await readSimilarity("rad-1", { baseUrl: "https://ductura.example.invalid", fetchImpl: async () => { throw new Error("pad"); } })).toEqual({ kind: "unavailable" });
    expect(await readSimilarity("rad-1", options({ status: 200, body: { state: "done" } }))).toEqual({ kind: "unavailable" });
    expect(await startSimilarity("rad-1", options({ status: 202 }))).toBe("started");
    expect(await startSimilarity("rad-1", answer(503, "unavailable"))).toBe("unavailable");
  });
  it("sends an exclusion and its restoration as agreed", async () => {
    const good = (route: string) => options(of(route).find(({ response }) => response.status < 300)!.response);
    expect(await excludeSimilaritySource("rad-1", "1f43cecceb48b245", "other", "Razlog.", good("work.similarity-exclusions.post"))).toMatchObject({ ok: true, status: 201 });
    const id = "7b6a5c4d-3e2f-4a1b-8c9d-0e1f2a3b4c51";
    expect(await restoreSimilaritySource("rad-1", id, "Razlog.", good("work.similarity-exclusion-restore.post"))).toMatchObject({ ok: true, status: 200 });
  });
  it("opens the copy at its place and keeps the text directive of a fragment", () => {
    expect(similarityCopyHref("a/b", "0123456789abcdef", { part: "pdf", fragment: "page=4" })).toBe("/api/v1/works/a%2Fb/similarity/sources/0123456789abcdef?part=pdf#page=4");
    expect(similarityCopyHref("a", "b", { part: "page", fragment: "x\"> y" })).toBe("/api/v1/works/a/similarity/sources/b?part=page#x%22%3E%20y");
  });
  it("links only web addresses", () => {
    expect(sourceAddress("https://a.example.invalid/x")).toBe("https://a.example.invalid/x");
    for (const url of [null, "javascript:alert(1)", "data:text/html,x", "nije adresa"]) expect(sourceAddress(url)).toBeNull();
  });
});
