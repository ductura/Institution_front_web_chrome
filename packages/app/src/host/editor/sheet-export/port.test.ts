import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { CSV_MIME, exportFileName, exportPath, readExport, XLSX_MIME } from "./port";

// Invented ids and bytes only.
const DOC = "doc-sheet-1";
const origin = "http://localhost";
(globalThis as { location?: unknown }).location ??= { origin };

type Route = { path: string; method: string; query?: { properties?: Record<string, unknown> } };
const routes = JSON.parse(readFileSync(new URL("../../../../../../src/client/migration-contracts.generated.json", import.meta.url), "utf8")) as Record<string, Route>;

const hex = async (bytes: Uint8Array<ArrayBuffer>) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (b) => b.toString(16).padStart(2, "0")).join("");
const zip = new Uint8Array([0x50, 0x4b, 3, 4, 1, 2, 3]);
const csv = new TextEncoder().encode("﻿A;B\r\n1;2\r\n");
const answer = (status: number, type: string | null, bytes: Uint8Array | null, extra: Record<string, string> = {}) =>
  (async () => new Response(bytes === null ? null : (bytes as BodyInit), { status, headers: { ...(type === null ? {} : { "content-type": type }), ...extra } })) as unknown as typeof fetch;

describe("exportPath (WEB-V14-SHEET-EXPORT)", () => {
  it("is the path the contract names for each operation", () => {
    expect(routes["work.export-sheet-csv.get"]!.path).toBe(exportPath("csv", "{documentId}").replace("%7BdocumentId%7D", "{documentId}"));
    expect(routes["work.export-sheet-xlsx-verified.get"]!.path).toBe(exportPath("xlsx", "{documentId}").replace("%7BdocumentId%7D", "{documentId}"));
    expect(routes["work.export-sheet-csv.get"]!.method).toBe("GET");
  });
  it("encodes the document id", () => { expect(exportPath("csv", "a/b c")).toBe("/api/v1/works/a%2Fb%20c/export/csv"); });
});

describe("readExport", () => {
  it("asks one GET without sheet or version, so the server gives the first sheet and the saved version", async () => {
    const seen: [string, RequestInit | undefined][] = [];
    const transport = (async (url: URL, init?: RequestInit) => { seen.push([String(url), init]); return new Response(csv as BodyInit, { status: 200, headers: { "content-type": `${CSV_MIME}; charset=utf-8` } }); }) as unknown as typeof fetch;
    const r = await readExport(transport, "csv", DOC);
    expect(r.kind).toBe("ready");
    expect(seen).toHaveLength(1);
    expect(seen[0]![0]).toBe(`${origin}/api/v1/works/${DOC}/export/csv`);
    expect(seen[0]![1]).toMatchObject({ method: "GET", credentials: "same-origin", redirect: "error" });
  });
  it("gives the CSV bytes unchanged", async () => {
    const r = await readExport(answer(200, CSV_MIME, csv), "csv", DOC);
    expect(r.kind === "ready" && Array.from(r.bytes)).toEqual(Array.from(csv));
  });
  const source = "e".repeat(64);
  const version = async () => ({ kind: "verified" as const, documentId: DOC, revision: 42, snapshotSha256: source });
  const digest = `sha-256=:${createHash("sha256").update(zip).digest("base64")}:`;
  const valid = { "x-export-sheet-sha256": source, "content-digest": digest };
  it("checks a saved revision, its sheet digest and the workbook digest separately", async () => {
    const transport: typeof fetch = async (url, init) => {
      expect(String(url)).toBe(`${origin}/api/v1/works/${DOC}/export/xlsx/verified?versionId=42`);
      return answer(200, XLSX_MIME, zip, valid)(url, init);
    };
    const r = await readExport(transport, "xlsx", DOC, undefined, version);
    expect(r.kind).toBe("ready");
    expect(r.kind === "ready" && r.sha256).toBe(await hex(zip));
  });
  it("refuses incomplete or mismatched digests even if the workbook starts with PK", async () => {
    const cases: Record<string, string>[] = [{}, { "x-export-sheet-sha256": source }, { "content-digest": digest },
      { ...valid, "x-export-sheet-sha256": "zz" }, { ...valid, "x-export-sheet-sha256": await hex(zip) },
      { ...valid, "content-digest": "sha-256=:AAAA:" }, { ...valid, "content-digest": digest + ", " + digest }];
    for (const headers of cases) {
      const r = await readExport(answer(200, XLSX_MIME, zip, headers), "xlsx", DOC, undefined, version);
      expect(r.kind).toBe(headers["x-export-sheet-sha256"] === source ? "mismatch" : "source-mismatch");
    }
    const cut = zip.subarray(0, 5);
    expect((await readExport(answer(200, XLSX_MIME, cut, valid), "xlsx", DOC, undefined, version)).kind).toBe("mismatch");
  });
  const older = (answerOld: typeof fetch, asked: string[]): typeof fetch => async (url, init) => {
    asked.push(String(url).slice(`${origin}/api/v1/works/${DOC}`.length));
    return String(url).includes("/verified") ? answer(404, null, null)(url, init) : answerOld(url, init);
  };
  it("asks an older server, which has no verified route, for the same revision on the older one", async () => {
    const asked: string[] = [];
    const r = await readExport(older(answer(200, XLSX_MIME, zip, { "x-export-sheet-sha256": source }), asked), "xlsx", DOC, undefined, version);
    expect(r.kind).toBe("ready");
    expect(asked).toEqual(["/export/xlsx/verified?versionId=42", "/export/xlsx?versionId=42"]);
    const other = await readExport(older(answer(200, XLSX_MIME, zip, { "x-export-sheet-sha256": "a".repeat(64) }), []), "xlsx", DOC, undefined, version);
    expect(other.kind).toBe("source-mismatch");
  });
  it("says not found when both routes do, and never falls back from a newer server's refusal", async () => {
    expect((await readExport(older(answer(404, null, null), []), "xlsx", DOC, undefined, version)).kind).toBe("not-found");
    let calls = 0;
    const down: typeof fetch = async (url, init) => { calls++; return answer(503, null, null)(url, init); };
    expect((await readExport(down, "xlsx", DOC, undefined, version)).kind).toBe("unavailable");
    expect(calls).toBe(1);
  });
  it("does not fetch an export for an invalid revision or another work", async () => {
    let calls = 0;
    for (const change of [{ revision: 0 }, { revision: 1.5 }, { documentId: "other" }, { snapshotSha256: "zz" }]) {
      const r = await readExport(async () => { calls++; return new Response(); }, "xlsx", DOC, undefined,
        async () => ({ ...await version(), ...change }));
      expect(r.kind).toBe("source-mismatch");
    }
    expect(calls).toBe(0);
  });
  it("never calls an empty answer, a wrong media type or a non-ZIP .xlsx a file", async () => {
    expect((await readExport(answer(200, CSV_MIME, new Uint8Array()), "csv", DOC)).kind).toBe("not-a-file");
    expect((await readExport(answer(200, "application/json", csv), "csv", DOC)).kind).toBe("not-a-file");
    expect((await readExport(answer(200, null, csv), "csv", DOC)).kind).toBe("not-a-file");
    expect((await readExport(answer(200, XLSX_MIME, csv), "xlsx", DOC, undefined, version)).kind).toBe("not-a-file");
    expect((await readExport(answer(200, CSV_MIME, zip), "xlsx", DOC, undefined, version)).kind).toBe("not-a-file");
  });
  it("maps the contract's errors: 401 sign-in, 404 not found (another person's work too), 422 invalid, 503 and others unavailable", async () => {
    const kinds = await Promise.all([401, 404, 422, 503, 500, 403, 204, 302].map(async (s) => (await readExport(answer(s, null, null), "csv", DOC)).kind));
    expect(kinds).toEqual(["signed-out", "not-found", "invalid", "unavailable", "unavailable", "unavailable", "unavailable", "unavailable"]);
  });
  it("is unavailable, not a file, when the request throws or the body breaks", async () => {
    expect((await readExport((async () => { throw new TypeError("net"); }) as unknown as typeof fetch, "csv", DOC)).kind).toBe("unavailable");
    const broken = (async () => ({ status: 200, headers: new Headers({ "content-type": CSV_MIME }), arrayBuffer: async () => { throw new Error("cut"); } })) as unknown as typeof fetch;
    expect((await readExport(broken, "csv", DOC)).kind).toBe("unavailable");
  });
});

describe("exportFileName", () => {
  it("replaces what a file name cannot hold and falls back to a name", () => {
    expect(exportFileName('Proračun: 1/2?', "csv")).toBe("Proračun_ 1_2_.csv");
    expect(exportFileName("  ", "xlsx")).toBe("tablica.xlsx");
    expect(exportFileName(null, "csv")).toBe("tablica.csv");
  });
});

describe("mounting", () => {
  it("SheetExport is mounted in the ready phase of SheetPage with the work's document id", () => {
    const page = readFileSync(new URL("../sheet/SheetPage.tsx", import.meta.url), "utf8");
    expect(page).toContain('import SheetExport from "../sheet-export/SheetExport";');
    expect(page).toMatch(/<SheetExport documentId=\{session\.documentId\}/);
  });
});
