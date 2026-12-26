import { describe, expect, it } from "vitest";

import { createApi, type ApiOptions } from "./api";
import { confirmImport, countWords, fileBase64, importFormatOf, previewImport, type ImportPreview, type ImportText } from "./import";

// ED-20 (NF2-P19): the import client over the generated contract, with a fake api. Invented ids and text.
const D = "33333333-3333-4333-8333-333333333333";
const I = "22222222-2222-4222-8222-222222222222";
const SHA = "a".repeat(64);
const file = (name: string, size = 10) => new File([new Uint8Array(size)], name);
type Call = { id: string; input: { params: unknown; body: unknown } };
function fake(answer: unknown) {
  const calls: Call[] = [];
  const api = async (id: string, input: Call["input"]) => { calls.push({ id, input }); return answer; };
  return { calls, api: api as unknown as Parameters<typeof previewImport>[2] };
}
const text = (t: string, marks: ImportText["marks"] = []): ImportText => ({ type: "text", text: t, marks });
const PREVIEW_BODY = {
  importId: I, manifestSha256: SHA, source: "import", evidenceKind: "imported", fileFormat: "docx",
  content: { schemaVersion: 2, sources: [], nodes: [
    { type: "heading", id: "00000000-0000-4000-8000-000000000001", level: 2, children: [text("Ogledni uvod")] },
    { type: "paragraph", id: "00000000-0000-4000-8000-000000000002", children: [text("Prvi "), text("odlomak", ["bold"]), text(" teksta.")] },
    { type: "paragraph", id: "00000000-0000-4000-8000-000000000003", children: [text("  ")] },
  ] },
  traces: [], rawByteLength: 10, fileName: "rad.docx", baseRevision: 3, expiresAt: "2026-11-25T12:00:00.000Z",
};

describe("previewImport", () => {
  it("sends the file as base64 and keeps the blocks with their marks, without empty ones", async () => {
    const { api, calls } = fake({ ok: true, status: 201, body: PREVIEW_BODY });
    const r = await previewImport(D, file("rad.docx", 3), api);
    expect(calls).toEqual([{ id: "work.imports.post", input: { params: { documentId: D }, query: undefined, body: { fileBase64: "AAAA", fileName: "rad.docx", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) } } }]);
    expect(r).toEqual({ kind: "preview", preview: {
      importId: I, manifestSha256: SHA, format: "docx", fileName: "rad.docx", words: 5, expiresAt: PREVIEW_BODY.expiresAt,
      ordinary: { documentId: D, importId: I, manifestSha256: SHA, baseRevision: 3, content: PREVIEW_BODY.content },
      blocks: [
        { type: "heading", level: 2, children: [text("Ogledni uvod")] },
        { type: "paragraph", children: [text("Prvi "), text("odlomak", ["bold"]), text(" teksta.")] },
      ],
    } });
  });
  it("keeps the key for the same file after a lost answer, and takes a new one for other bytes, another name or after a refusal", async () => {
    const lost = fake({ ok: false, status: 503, code: "unavailable" });
    const refused = fake({ ok: false, status: 422, code: "invalid_document" });
    const bytes = (value: number, name: string) => new File([new Uint8Array([value])], name);
    const keyOf = async (sent: File, by = lost) => {
      await previewImport(D, sent, by.api);
      return (by.calls.at(-1) as { input: { body: { requestKey: string } } }).input.body.requestKey;
    };
    const first = await keyOf(bytes(1, "a.docx"));
    expect(await keyOf(bytes(1, "a.docx"))).toBe(first);
    const otherBytes = await keyOf(bytes(2, "a.docx"));
    const otherName = await keyOf(bytes(2, "b.docx"));
    expect(new Set([first, otherBytes, otherName]).size).toBe(3);
    expect(await keyOf(bytes(2, "b.docx"), refused)).toBe(otherName);
    expect(await keyOf(bytes(2, "b.docx"))).not.toBe(otherName);
  });
  it("refuses a wrong type, an empty or a file over 2 MB before any call", async () => {
    const { api, calls } = fake({ ok: true, status: 201, body: PREVIEW_BODY });
    expect(await previewImport(D, file("rad.txt"), api)).toEqual({ kind: "refused", reason: "type" });
    expect(await previewImport(D, file("rad.docx", 0), api)).toEqual({ kind: "refused", reason: "empty" });
    expect(await previewImport(D, file("rad.pdf", 2 * 1024 * 1024 + 1), api)).toEqual({ kind: "refused", reason: "tooLarge" });
    expect(calls).toHaveLength(0);
  });
  it("maps the server's codes", async () => {
    const answer = async (status: number, code: string) => previewImport(D, file("a.pdf"), fake({ ok: false, status, code }).api);
    expect(await answer(401, "unauthorized")).toEqual({ kind: "signedOut" });
    expect(await answer(403, "import_not_allowed")).toEqual({ kind: "notAllowed" });
    expect(await answer(413, "body_too_large")).toEqual({ kind: "refused", reason: "tooLarge" });
    expect(await answer(415, "unsupported_media_type")).toEqual({ kind: "refused", reason: "type" });
    expect(await answer(422, "pdf_no_text_layer")).toEqual({ kind: "refused", reason: "noTextLayer" });
    expect(await answer(422, "invalid_document")).toEqual({ kind: "refused", reason: "unreadable" });
    expect(await answer(503, "unavailable")).toEqual({ kind: "unavailable" });
  });
  it("is unavailable when the format differs, empty when no text is left, unavailable when the call throws", async () => {
    expect(await previewImport(D, file("a.pdf"), fake({ ok: true, status: 201, body: PREVIEW_BODY }).api)).toEqual({ kind: "unavailable" });
    const blank = { ...PREVIEW_BODY, content: { ...PREVIEW_BODY.content, nodes: [PREVIEW_BODY.content.nodes[2]] } };
    expect(await previewImport(D, file("a.docx"), fake({ ok: true, status: 201, body: blank }).api)).toEqual({ kind: "refused", reason: "empty" });
    const broken = (async () => { throw new Error("mreža"); }) as unknown as Parameters<typeof previewImport>[2];
    expect(await previewImport(D, file("a.docx"), broken)).toEqual({ kind: "unavailable" });
  });
  it("names the format by extension only and counts words", () => {
    expect(importFormatOf({ name: "A.DOCX" })).toBe("docx");
    expect(importFormatOf({ name: "a.doc" })).toBeNull();
    expect(countWords([{ type: "paragraph", children: [text("Dvije riječi")] }])).toBe(2);
  });
  it("encodes a large file without overflowing", async () => {
    const big = await fileBase64(new Blob([new Uint8Array(200_000)]));
    expect(big.length).toBe(Math.ceil(200_000 / 3) * 4);
  });
});

describe("confirmImport", () => {
  const preview: ImportPreview = { importId: I, manifestSha256: SHA, format: "docx", fileName: "rad.docx", blocks: [], words: 0, expiresAt: PREVIEW_BODY.expiresAt };
  it("sends the preview's manifest and returns the event", async () => {
    const { api, calls } = fake({ ok: true, status: 200, body: { importId: I, eventId: "e-1" } });
    expect(await confirmImport(D, preview, api)).toEqual({ kind: "confirmed", eventId: "e-1" });
    expect(calls[0]).toEqual({ id: "work.imports.confirm.post", input: { params: { documentId: D, importId: I }, query: undefined, body: { importId: I, manifestSha256: SHA } } });
  });
  it("maps expired, changed, forbidden and a foreign event", async () => {
    const answer = async (status: number, code: string) => confirmImport(D, preview, fake({ ok: false, status, code }).api);
    expect(await answer(410, "import_expired")).toEqual({ kind: "expired" });
    expect(await answer(404, "import_not_found")).toEqual({ kind: "expired" });
    expect(await answer(409, "import_revision_changed")).toEqual({ kind: "changed" });
    expect(await answer(403, "import_not_allowed")).toEqual({ kind: "notAllowed" });
    expect(await answer(401, "unauthorized")).toEqual({ kind: "signedOut" });
    expect(await answer(409, "import_manifest_mismatch")).toEqual({ kind: "unavailable" });
    expect(await confirmImport(D, preview, fake({ ok: true, status: 200, body: { importId: "x", eventId: "e" } }).api)).toEqual({ kind: "unavailable" });
  });
});

describe("ordinary DOCX and PDF confirmation", () => {
  const marker = `m8-v1:${SHA}`;
  const confirmed = { kind: "confirmed", eventId: "e-1" };
  const accepted = { importId: I, eventId: "e-1" };
  const baseUrl = "https://ductura.example.invalid";
  function exchange(header: string | null, body: unknown = accepted, status = 200) {
    const calls: { base: string | null; body: unknown }[] = [];
    const options: ApiOptions = { baseUrl, fetchImpl: async (_, init) => {
      calls.push({ base: new Headers(init?.headers).get("ductus-import-base"), body: JSON.parse(String(init?.body)) });
      return Response.json(body, { status, headers: header === null ? {} : { "ductus-import-evidence": header } });
    } };
    return { calls, client: createApi(options) };
  }
  async function prepared(body: unknown = PREVIEW_BODY, name = "rad.docx") {
    const { api } = fake({ ok: true, status: 201, body });
    const result = await previewImport(D, file(name), api);
    if (result.kind !== "preview") throw new Error(result.kind);
    return result.preview;
  }
  it.each([0, 3, Number.MAX_SAFE_INTEGER])("preserves the full keyed preview at revision %i", async (baseRevision) => {
    const original = { ...PREVIEW_BODY, baseRevision };
    const prepare = exchange(null, original, 201);
    const result = await previewImport(D, file("rad.docx"), prepare.client);
    expect(prepare.calls).toEqual([{ base: null, body: expect.objectContaining({ requestKey: expect.any(String) }) }]);
    if (result.kind !== "preview") throw new Error(result.kind);
    const confirm = exchange(marker);
    expect(await confirmImport(D, { ...result.preview }, confirm.client)).toEqual({
      ...confirmed, confirmedImport: { documentId: D, importId: I, manifestSha256: SHA, baseRevision, content: original.content },
    });
    expect(confirm.calls).toEqual([{ base: String(baseRevision), body: { importId: I, manifestSha256: SHA } }]);
  });
  it("binds plain PDF lines only to the same keyed preview and server receipt", async () => {
    const content = { schemaVersion: 2, sources: [], nodes: [
      { type: "paragraph", id: "00000000-0000-4000-8000-000000000001", children: [text("Prvi redak.")] },
      { type: "paragraph", id: "00000000-0000-4000-8000-000000000002", children: [text("Drugi redak.")] },
    ] };
    const pdf = { ...PREVIEW_BODY, fileFormat: "pdf", fileName: "rad.pdf", content };
    const prepare = exchange(null, pdf, 201);
    const result = await previewImport(D, file(pdf.fileName), prepare.client);
    if (result.kind !== "preview") throw new Error(result.kind);
    expect(prepare.calls).toEqual([{ base: null, body: expect.objectContaining({ requestKey: expect.any(String) }) }]);
    const confirm = exchange(marker);
    expect(await confirmImport(D, result.preview, confirm.client)).toEqual({
      ...confirmed, confirmedImport: { documentId: D, importId: I, manifestSha256: SHA, baseRevision: 3, content },
    });
    expect(confirm.calls).toEqual([{ base: "3", body: { importId: I, manifestSha256: SHA } }]);
    for (const header of [null, "m8-v1:" + "b".repeat(64)]) {
      expect(await confirmImport(D, result.preview, exchange(header).client)).toEqual(confirmed);
    }
    for (const children of [[text(" ")], [text("Drugi redak.", ["bold"])], [text("Drugi "), text("redak.")]]) {
      const nodes = [content.nodes[0], { ...content.nodes[1], children }];
      const preview = await prepared({ ...pdf, content: { ...content, nodes } }, pdf.fileName);
      expect(preview.ordinary).toBeUndefined();
      expect(await confirmImport(D, preview, exchange(marker).client)).toEqual(confirmed);
    }
  });
  it.each([null, "", "m8-v1:" + "b".repeat(64), marker + ", " + marker, "m8-v2:" + SHA, marker.toUpperCase()])(
    "leaves a successful import unbound for %s", async header => {
      expect(await confirmImport(D, await prepared(), exchange(header).client)).toEqual(confirmed);
    });
  it("ignores the marker on an error, a foreign ID or a malformed success", async () => {
    const preview = await prepared();
    expect(await confirmImport(D, preview, exchange(marker, { error: "import_revision_changed" }, 409).client)).toEqual({ kind: "changed" });
    for (const body of [{ ...accepted, importId: D }, { importId: I }]) {
      expect(await confirmImport(D, preview, exchange(marker, body).client)).toEqual({ kind: "unavailable" });
    }
  });
  it("keeps the previous confirmation for other previews, documents and unsafe revisions", async () => {
    const preview = await prepared();
    const others = [
      { ...preview, ordinary: undefined }, { ...preview, importId: D }, { ...preview, manifestSha256: "b".repeat(64) },
      { ...preview, ordinary: { ...preview.ordinary!, documentId: I } },
      await prepared({ ...PREVIEW_BODY, fileFormat: "pdf" }, "rad.pdf"),
      await prepared({ ...PREVIEW_BODY, content: { ...PREVIEW_BODY.content, sources: [{}] } }),
      ...await Promise.all([-1, 0.1, Number.MAX_SAFE_INTEGER + 1].map(baseRevision => prepared({ ...PREVIEW_BODY, baseRevision }))),
    ];
    for (const other of others) {
      const confirmation = exchange("m8-v1:" + other.manifestSha256, { ...accepted, importId: other.importId });
      expect(await confirmImport(D, other, confirmation.client)).toEqual(confirmed);
      expect(confirmation.calls.map(call => call.base)).toEqual([null]);
    }
  });
});
