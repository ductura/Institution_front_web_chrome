import { describe, expect, it } from "vitest";

import { createApi, responseMatches } from "./api";
import { collectDocxImages, confirmImport, countWords, DOCX_CITED_ROUTE, DOCX_FILE_REVIEW_ROUTE, DOCX_FILE_ROUTE, DOCX_REVIEW_ROUTE, fileBase64, importFormatOf, prepareDocxImport, previewImport, reviewDocxImport, type ImportPreview, type ImportText } from "./import";
import vectors from "./migration-contract-vectors.generated.json";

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
    { type: "heading", id: "h1", level: 2, children: [text("Ogledni uvod")] },
    { type: "paragraph", id: "p1", children: [text("Prvi "), text("odlomak", ["bold"]), text(" teksta.")] },
    { type: "paragraph", id: "p2", children: [text("  ")] },
  ] },
  traces: [], rawByteLength: 10, fileName: "rad.docx", baseRevision: 3, expiresAt: "2026-11-25T12:00:00.000Z",
};

describe("reviewDocxImport", () => {
  const OLD = "work.imports.preview.post";
  const V4 = { ok: true, status: 200, body: { importId: I, content: { schemaVersion: 4, sources: [], nodes: [] }, omitted: [] } };
  /** Answers per route; an Error is a request that never got an answer. */
  function routes(answers: Record<string, unknown>) {
    const asked: string[] = [];
    const inputs: unknown[] = [];
    const api = async (id: string, input: unknown) => {
      asked.push(id);
      inputs.push(input);
      if (answers[id] instanceof Error) throw answers[id];
      return answers[id];
    };
    return { asked, inputs, api: api as unknown as Parameters<typeof reviewDocxImport>[2] };
  }
  const refusal = (status: number, code: string) => ({ ok: false, status, code });
  const NO_ROUTE = refusal(404, "not_found");
  const OLDER = { [DOCX_FILE_REVIEW_ROUTE]: NO_ROUTE };
  /** A server with the v5 review but without citations. */
  const withoutCited = (body: unknown) => createApi({ baseUrl: "https://ductura.example.invalid", fetchImpl: async (url) =>
    (url instanceof Request ? url.url : String(url)).match(/\/review-(?:file|cited)$/u) ? Response.json({ error: "not_found" }, { status: 404 }) : Response.json(body) });

  it("keeps revision counts without adopting the detailed manifest on any review route", async () => {
    const traces = [{ traceKind: "insertion", count: 3 }];
    for (const answering of [OLD, DOCX_REVIEW_ROUTE, DOCX_CITED_ROUTE, DOCX_FILE_REVIEW_ROUTE]) {
      const review = { ...V4, body: { ...V4.body, traces } };
      const { api } = routes({ ...OLDER, [DOCX_CITED_ROUTE]: NO_ROUTE, [DOCX_REVIEW_ROUTE]: NO_ROUTE, [OLD]: NO_ROUTE, [answering]: review });
      expect(await reviewDocxImport(D, file("rad.docx"), api)).toEqual({ content: V4.body.content, omitted: [], traces, ...(answering === DOCX_FILE_REVIEW_ROUTE && { whole: true }) });
    }
  });
  it("asks the review of the whole file first, and only its answer says the file can enter whole", async () => {
    const { api, asked } = routes({ [DOCX_FILE_REVIEW_ROUTE]: V4, [DOCX_CITED_ROUTE]: V4 });
    expect(await reviewDocxImport(D, file("rad.docx"), api)).toEqual({ content: V4.body.content, omitted: [], whole: true });
    expect(asked).toEqual([DOCX_FILE_REVIEW_ROUTE]);
  });
  it("asks the route with citations once and keeps only the content and the omissions", async () => {
    const content = { schemaVersion: 5, sources: [], nodes: [{ type: "formula", id: "f1", tex: "a+b" }] };
    const { api, asked, inputs } = routes({ ...OLDER, [DOCX_CITED_ROUTE]: { ok: true, status: 200, body: { importId: I, manifestSha256: SHA, content, omitted: [] } }, [OLD]: V4 });
    expect(await reviewDocxImport(D, file("rad.docx", 3), api)).toEqual({ content, omitted: [] });
    expect(asked).toEqual([DOCX_FILE_REVIEW_ROUTE, DOCX_CITED_ROUTE]);
    const sent = { params: { documentId: D }, query: undefined, body: { fileBase64: "AAAA", fileName: "rad.docx" } };
    expect(inputs).toEqual([sent, sent]);
  });
  it("asks the v5 route with the same file when the server has none with citations", async () => {
    const { api, asked, inputs } = routes({ ...OLDER, [DOCX_CITED_ROUTE]: NO_ROUTE, [DOCX_REVIEW_ROUTE]: V4, [OLD]: V4 });
    expect(await reviewDocxImport(D, file("rad.docx", 3), api)).toEqual({ content: V4.body.content, omitted: [] });
    expect(asked).toEqual([DOCX_FILE_REVIEW_ROUTE, DOCX_CITED_ROUTE, DOCX_REVIEW_ROUTE]);
    expect(inputs[1]).toEqual(inputs[0]);
  });
  it("asks the v4 route with the same file when the server has no v5 route", async () => {
    const { api, asked, inputs } = routes({ ...OLDER, [DOCX_CITED_ROUTE]: NO_ROUTE, [DOCX_REVIEW_ROUTE]: NO_ROUTE, [OLD]: V4 });
    expect(await reviewDocxImport(D, file("rad.docx", 3), api)).toEqual({ content: V4.body.content, omitted: [] });
    expect(asked).toEqual([DOCX_FILE_REVIEW_ROUTE, DOCX_CITED_ROUTE, DOCX_REVIEW_ROUTE, OLD]);
    expect(inputs[2]).toEqual(inputs[0]);
  });
  it.each([
    ["401", refusal(401, "unauthorized")], ["403", refusal(403, "import_not_allowed")], ["another 404", refusal(404, "unexpected")],
    ["413", refusal(413, "body_too_large")], ["422", refusal(422, "invalid_document")], ["503", refusal(503, "unavailable")],
    ["an answer outside the contract", refusal(200, "unexpected")], ["a lost connection", new TypeError("Failed to fetch")],
  ])("does not ask an older route after %s", async (_name, answer) => {
    for (const [last, before] of [[DOCX_FILE_REVIEW_ROUTE, {}], [DOCX_CITED_ROUTE, OLDER], [DOCX_REVIEW_ROUTE, { ...OLDER, [DOCX_CITED_ROUTE]: NO_ROUTE }]] as const) {
      const { api, asked } = routes({ [DOCX_REVIEW_ROUTE]: V4, [OLD]: V4, [last]: answer, ...before });
      expect(await reviewDocxImport(D, file("rad.docx"), api)).toBeUndefined();
      expect(asked).toEqual([...Object.keys(before), last]);
    }
  });
  it("takes underline, formulas and lists through the closed answer check, and nothing beside them", async () => {
    const node = (n: number) => `66666666-6666-4666-8666-66666666666${n}`;
    const content = { schemaVersion: 5, sources: [], nodes: [
      { type: "paragraph", id: node(1), children: [{ type: "text", text: "Podcrtano", marks: ["underline", "imported"] }, { type: "inlineFormula", tex: "x^2" }] },
      { type: "formula", id: node(2), tex: "a+b" },
      { type: "orderedItem", id: node(3), level: 1, listStyle: "lowerLetterParen", start: 3, children: [{ type: "text", text: "Stavka", marks: ["imported"] }] },
    ] };
    const omitted = [{ omittedKind: "image", count: 2 }];
    const body = { importId: I, manifestSha256: SHA, source: "import", evidenceKind: "imported", fileFormat: "docx", content, traces: [], omitted, rawByteLength: 10, fileName: "rad.docx" };
    const matches = (value: object) => responseMatches(DOCX_REVIEW_ROUTE, 200, value, JSON.stringify(value).length);
    expect(matches(body)).toBe(true);
    expect(matches({ ...body, invented: true })).toBe(false);
    const { fileName: _left, ...short } = body;
    expect(matches(short)).toBe(false);
    expect(await reviewDocxImport(D, file("rad.docx"), withoutCited(body))).toEqual({ content, omitted });
  });
  it("takes the server's own example with citations and their sources", async () => {
    const { response } = vectors.find(({ name }) => name === "review-cited-zotero-and-mendeley")!;
    const sent: unknown[] = [];
    const api = createApi({ baseUrl: "https://ductura.example.invalid", fetchImpl: async (url) => {
      const path = new URL(url instanceof Request ? url.url : url).pathname;
      sent.push(path);
      return path.endsWith("/review-file") ? Response.json({ error: "not_found" }, { status: 404 }) : Response.json(response.body);
    } });
    const { content, omitted, formattingOmitted } = response.body as unknown as { content: { sources: unknown[] }; omitted: unknown[]; formattingOmitted: unknown[] };
    expect(await reviewDocxImport(D, file("rad.docx"), api)).toEqual({ content, omitted, formattingOmitted });
    expect(content.sources).toHaveLength(2);
    expect(sent).toEqual(["review-file", "review-cited"].map((route) => `/api/v1/works/${D}/imports/${route}`));
  });
  it("takes the answer with and without the formatting left out, any well-formed kind, and nothing else", async () => {
    const node = { type: "paragraph", id: "66666666-6666-4666-8666-666666666661", children: [{ type: "text", text: "Ogledno", marks: ["imported"] }] };
    const body = { importId: I, manifestSha256: SHA, source: "import", evidenceKind: "imported", fileFormat: "docx",
      content: { schemaVersion: 5, sources: [], nodes: [node] }, traces: [], omitted: [], rawByteLength: 10, fileName: "rad.docx" };
    const read = (value: object) => reviewDocxImport(D, file("rad.docx"), withoutCited(value));
    const older = await read(body);
    expect(older).toEqual({ content: body.content, omitted: [] });
    expect(older).not.toHaveProperty("formattingOmitted");
    for (const formattingOmitted of [[], [{ kind: "color", count: 2 }, { kind: "laterKind", count: 1 }]]) {
      expect(await read({ ...body, formattingOmitted })).toEqual({ content: body.content, omitted: [], formattingOmitted });
    }
    for (const formattingOmitted of [null, {}, [{ kind: "Boja teksta", count: 1 }], [{ kind: "color", count: 0 }], [{ kind: "color" }],
      [{ kind: "color", count: 1, text: "Ogledno" }], Array.from({ length: 33 }, (_, n) => ({ kind: `k${n}`, count: 1 }))]) {
      expect(await read({ ...body, formattingOmitted }), JSON.stringify(formattingOmitted)).toBeUndefined();
    }
    expect(await read({ ...body, formattingOmitted: [], fontsOmitted: [] })).toBeUndefined();
  });
  it("tells a missing route from an invalid answer through the real client", async () => {
    const paths: string[] = [];
    const through = (status: number, body: unknown) => createApi({ baseUrl: "https://ductura.example.invalid", fetchImpl: async (url) => {
      paths.push(new URL(url instanceof Request ? url.url : url).pathname.split("/").at(-1)!);
      return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    } });
    expect(await reviewDocxImport(D, file("rad.docx"), through(200, { invented: true }))).toBeUndefined();
    expect(paths).toHaveLength(1);
    paths.length = 0;
    expect(await reviewDocxImport(D, file("rad.docx"), through(404, { error: "not_found" }))).toBeUndefined();
    expect(paths).toEqual(["review-file", "review-cited", "review", "preview"]);
  });
});

// ED-POB-62: the whole file is prepared only for a confirmed preview, and only its own manifest confirms it.
describe("prepareDocxImport", () => {
  const PREPARED = { importId: I, manifestSha256: SHA, content: { schemaVersion: 5, sources: [], nodes: [] }, omitted: [] };
  it("sends the file, the choice of citations and a key, and keeps what confirms and fills the import", async () => {
    const { api, calls } = fake({ ok: true, status: 201, body: { ...PREPARED, rawByteLength: 3 } });
    expect(await prepareDocxImport(D, file("rad.docx", 3), false, api)).toEqual({ kind: "prepared", whole: { ...PREPARED, comments: [] } });
    expect(calls).toEqual([{ id: DOCX_FILE_ROUTE, input: { params: { documentId: D }, query: undefined,
      body: { fileBase64: "AAAA", fileName: "rad.docx", citations: false, requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) } } }]);
  });
  it("repeats a lost answer under the same key, and takes another for the other choice of citations", async () => {
    const { api, calls } = fake({ ok: false, status: 503, code: "unavailable" });
    for (const citations of [true, true, false]) expect(await prepareDocxImport(D, file("rad.docx", 5), citations, api)).toEqual({ kind: "unavailable" });
    const [first, second, other] = calls.map(({ input }) => (input.body as { requestKey: string }).requestKey);
    expect(second).toBe(first);
    expect(other).not.toBe(first);
  });
  it.each([[404, "not_found", { kind: "missing" }], [401, "unauthorized", { kind: "signedOut" }], [403, "import_not_allowed", { kind: "notAllowed" }],
    [413, "body_too_large", { kind: "refused", reason: "tooLarge" }], [422, "invalid_document", { kind: "refused", reason: "unreadable" }]])("says what %s %s means", async (status, code, expected) => {
    expect(await prepareDocxImport(D, file("rad.docx"), true, fake({ ok: false, status, code }).api)).toEqual(expected);
  });
  it("takes the server's own examples through the closed answer check", () => {
    const own = vectors.filter(({ route, response }) => route === DOCX_FILE_ROUTE && response.status === 201);
    expect(own.length).toBeGreaterThan(0);
    for (const { name, response } of own) expect(responseMatches(DOCX_FILE_ROUTE, response.status, response.body, JSON.stringify(response.body).length), name).toBe(true);
  });
});

// ED-POB-169: the server may send the Word comments beside the text; the closed answer check takes both shapes.
describe("comments read from Word", () => {
  const comments = [{ nodeId: "66666666-6666-4666-8666-666666666661", quote: "Prvi", text: "Ogledni komentar.", shortened: false }, { nodeId: null, quote: null, text: "Bez mjesta.", shortened: true }];
  const commentsUnread = [{ reason: "resolved", count: 1 }];
  const id = "66666666-6666-4666-8666-666666666661";
  const content = (schemaVersion: number) => ({ schemaVersion, sources: [], nodes: [{ type: "paragraph", id, children: [{ type: "text", text: "Ogledno", marks: schemaVersion === 2 ? [] : ["imported"] }] }] });
  const { baseRevision, expiresAt, ...SHOWN } = { ...PREVIEW_BODY, content: content(5), omitted: [] };
  const ROUTES = [["work.imports.post", 201, { ...PREVIEW_BODY, content: content(2), baseRevision, expiresAt }], ["work.imports.review.post", 200, SHOWN], ["work.imports.review-cited.post", 200, { ...SHOWN, formattingOmitted: [] }],
    ["work.imports.preview-lists.post", 200, SHOWN]] as const;
  it("accepts an answer with and without them on every route, and nothing beside them", () => {
    for (const [route, status, body] of ROUTES) {
      const accepts = (value: object) => responseMatches(route, status, value, JSON.stringify(value).length);
      expect(accepts(body), route).toBe(true);
      expect(accepts({ ...body, comments, commentsUnread }), route).toBe(true);
      expect(accepts({ ...body, comments: [{ ...comments[0], author: "Ogledni mentor" }] }), route).toBe(false);
    }
  });
});

describe("previewImport", () => {
  it("retains DOCX trace counts separately from the text blocks", async () => {
    const traces = [{ traceKind: "comment", count: 2 }, { traceKind: "deletion", count: 1 }];
    const { api } = fake({ ok: true, status: 201, body: { ...PREVIEW_BODY, traces } });
    const result = await previewImport(D, file("rad.docx"), api);
    expect(result).toMatchObject({ kind: "preview", preview: { traces, words: 5 } });
  });
  it("sends the file as base64 and keeps the blocks with their marks, without empty ones", async () => {
    const { api, calls } = fake({ ok: true, status: 201, body: PREVIEW_BODY });
    const r = await previewImport(D, file("rad.docx", 3), api);
    expect(calls).toEqual([{ id: "work.imports.post", input: { params: { documentId: D }, query: undefined, body: { fileBase64: "AAAA", fileName: "rad.docx", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) } } }]);
    expect(r).toEqual({ kind: "preview", preview: {
      importId: I, manifestSha256: SHA, format: "docx", fileName: "rad.docx", words: 5, expiresAt: PREVIEW_BODY.expiresAt,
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

it("stores images only on explicit request and never confirms the import",async()=>{
 const {api,calls}=fake({ok:true,status:200,body:{content:{nodes:[{type:"image"},{type:"orderedItem"},{type:"bulletItem"}]}}});
 expect(await collectDocxImages(D,file("rad.docx",3),api)).toEqual({images:1,items:2});
 expect(calls.map(c=>c.id)).toEqual(["work.imports.preview-lists.post"]);
 expect(calls[0]?.input.body).toEqual({fileBase64:"AAAA",fileName:"rad.docx"});
});
it("does not retry a refused attachment request",async()=>{
 const {api,calls}=fake({ok:false,status:403,code:"forbidden"});
 await expect(collectDocxImages(D,file("rad.docx"),api)).rejects.toThrow("forbidden");
 expect(calls).toHaveLength(1);
});

describe("ED-POB-169: comments from Word", () => {
  it("points each comment at its kept block and passes the unread counts", async () => {
    const [heading, paragraph, empty] = PREVIEW_BODY.content.nodes;
    const ids = ["44444444-4444-4444-8444-444444444444", "55555555-5555-4555-8555-555555555555", "66666666-6666-4666-8666-666666666666"];
    const nodes = [{ ...heading, id: ids[0] }, { ...empty, id: ids[2] }, { ...paragraph, id: ids[1] }];
    const { api } = fake({ ok: true, status: 200, body: { ...PREVIEW_BODY, content: { ...PREVIEW_BODY.content, nodes },
      comments: [
        { nodeId: ids[1], quote: "odlomak", text: "Dodaj izvor.", shortened: false },
        { nodeId: null, quote: null, text: "Zaglavlje.", shortened: true },
      ],
      commentsUnread: [{ reason: "reply", count: 2 }] } });
    const answer = await previewImport(D, file("rad.docx"), api);
    expect(answer.kind === "preview" && answer.preview.comments).toEqual([
      { block: 1, quote: "odlomak", text: "Dodaj izvor.", shortened: false },
      { block: null, quote: null, text: "Zaglavlje.", shortened: true },
    ]);
    expect(answer.kind === "preview" && answer.preview.commentsUnread).toEqual([{ reason: "reply", count: 2 }]);
  });
});
