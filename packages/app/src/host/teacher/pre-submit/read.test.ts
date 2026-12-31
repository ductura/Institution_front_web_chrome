import { describe, expect, it, vi } from "vitest";

import { createApi } from "@/client/api";
import { canonicalizeJcs } from "../../../../../editor-core/src/document/forensics/jcs";
import { readSubmittedVersion } from "./read";
import { openPlaces } from "./model";

// Invented v3 document: one heading and one open place (unknown source).
const SRC = { id: "11111111-1111-4111-8111-111111111111", type: "book", authors: [{ kind: "person", family: "Autor A", given: "Ana" }], year: 2019, title: "Ogledna knjiga", place: "Grad", publisher: "Nakladnik" };
const DOC = {
  schemaVersion: 3, sources: [SRC], nodes: [
    { type: "heading", level: 1, id: "44444444-4444-4444-8444-444444444441", children: [{ type: "text", text: "Uvod", marks: [] }] },
    { type: "paragraph", id: "22222222-2222-4222-8222-222222222221", children: [{ type: "citation", sourceId: "33333333-3333-4333-8333-333333333333" }] },
  ],
};
const CANON = canonicalizeJcs(DOC);

const callOf = (answer: unknown) => vi.fn(async () => answer) as never;
const ok = (revision: number, document: string, current = true) => ({ ok: true, status: 200, body: { revision, current, round: 1, document } });

describe("teacher read of the submitted revision (NAS-R20-RUTA)", () => {
  it("asks the teacher route for the given revision, not the owner route, and reads the document", async () => {
    const call = callOf(ok(1, CANON));
    const read = await readSubmittedVersion("izmisljeni-rad-0001", 1, call);
    expect((call as unknown as ReturnType<typeof vi.fn>).mock.calls[0]).toEqual([
      "teacher.work.submission-version.get", { params: { documentId: "izmisljeni-rad-0001", revision: "1" }, query: undefined, body: undefined },
    ]);
    expect(read.kind).toBe("document");
    if (read.kind === "document") expect(openPlaces(read.document)).toEqual(["1. Uvod, odlomak 1"]);
  });
  it.each([4, 5])("reads a v%i submission, the version the editor saves, and finds its open places, also in a box", async (schemaVersion) => {
    const cite = { type: "citation", sourceId: "33333333-3333-4333-8333-333333333333" };
    const doc = { schemaVersion, sources: [], nodes: [
      { type: "heading", level: 1, id: "44444444-4444-4444-8444-444444444441", children: [{ type: "text", text: "Uvod", marks: [] }] },
      { type: "formula", id: "55555555-5555-4555-8555-555555555551", tex: "a+b" },
      { type: "box", id: "55555555-5555-4555-8555-555555555552", kind: "example", children: [{ type: "paragraph", id: "22222222-2222-4222-8222-222222222221", children: [{ type: "inlineFormula", tex: "x" }, cite] }] },
    ] };
    const read = await readSubmittedVersion("izmisljeni-rad-0001", 1, callOf(ok(1, canonicalizeJcs(doc))));
    expect(read.kind).toBe("document");
    if (read.kind === "document") expect(openPlaces(read.document)).toEqual(["1. Uvod, odlomak 1"]);
  });
  it("opens an earlier submission the same way as the live one", async () => {
    const read = await readSubmittedVersion("izmisljeni-rad-0001", 1, callOf(ok(1, CANON, false)));
    expect(read.kind).toBe("document");
  });
  it("reads a text submission with and without its kinds (server API 1.432.0), and never shows a deck as text", async () => {
    // Through the real client, which holds the answer to the contract extract.
    const read = (body: object) => readSubmittedVersion("izmisljeni-rad-0001", 1, createApi({
      baseUrl: "https://primjer.invalid",
      fetchImpl: async () => new Response(JSON.stringify({ revision: 1, current: true, round: 1, ...body }), { status: 200, headers: { "content-type": "application/json" } }),
    } as never));
    expect((await read({ document: CANON })).kind).toBe("document");
    expect((await read({ document: CANON, documentKind: "text", workKind: "text" })).kind).toBe("document");
    expect(await read({ document: canonicalizeJcs({ schemaVersion: 1, slides: [] }), documentKind: "slides", workKind: "slides" })).toEqual({ kind: "unavailable" });
  });
  it("404 is notFound (someone else's work, a revision that was never submitted), 401 signedOut, other errors unavailable", async () => {
    expect(await readSubmittedVersion("x", 1, callOf({ ok: false, status: 404, code: "not_found" }))).toEqual({ kind: "notFound" });
    expect(await readSubmittedVersion("x", 1, callOf({ ok: false, status: 401, code: "unauthorized" }))).toEqual({ kind: "signedOut" });
    expect(await readSubmittedVersion("x", 1, callOf({ ok: false, status: 503, code: "unavailable" }))).toEqual({ kind: "unavailable" });
    expect(await readSubmittedVersion("x", 1, vi.fn(async () => { throw new Error("net"); }) as never)).toEqual({ kind: "unavailable" });
  });
  it("a bad revision never reaches the server; a wrong revision, non-canonical or invalid document is unavailable", async () => {
    const call = callOf(ok(1, CANON));
    for (const bad of [0, -1, 1.5, Number.NaN]) expect(await readSubmittedVersion("x", bad, call)).toEqual({ kind: "unavailable" });
    expect((call as unknown as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(0);
    expect(await readSubmittedVersion("x", 2, callOf(ok(1, CANON)))).toEqual({ kind: "unavailable" });
    expect(await readSubmittedVersion("x", 1, callOf(ok(1, JSON.stringify(DOC, null, 2))))).toEqual({ kind: "unavailable" });
    expect(await readSubmittedVersion("x", 1, callOf(ok(1, "{}")))).toEqual({ kind: "unavailable" });
  });
});
