import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { validateDocumentV4, validateDocumentV5, validateVersionedDocument, documentWordCount, documentWordCountV4 } from "@/domain/document";

import { wordCount } from "../../../packages/app/src/host/student/submission/submit/model";
import { oneAtATime, readWork, textOf, whileShown } from "./Submission";

// WEB-26: the open of the work and the one-request guard. Invented work only.
const DOC = { schemaVersion: 1, nodes: [{ id: "11111111-1111-4111-8111-111111111111", type: "paragraph", children: [{ type: "text", text: "Ogledni tekst.", marks: [] }] }] };
const BYTES = Buffer.from(JSON.stringify(DOC), "utf8");
const HASH = createHash("sha256").update(BYTES).digest("hex");
const ASSIGNMENT = "7c1e2f3a-4b5c-4d6e-8f70-0a1b2c3d4e5f";

const opened = (over: Record<string, unknown> = {}) => ({
  status: "opened", documentId: "doc-izmisljeni-1", evidenceProfileId: "profil-izmisljeni", currentRevision: 3,
  documentHash: HASH, headSegmentHash: null, lastSequenceTo: 0, document: BYTES.toString("base64"),
  receiptKeys: [], submitted: false, ...over,
});

function server(status: number, body: unknown, seen: { headers?: Headers; body?: unknown } = {}) {
  return {
    baseUrl: "http://localhost",
    fetchImpl: (async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      seen.headers = request.headers;
      seen.body = await request.json();
      return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    }) as typeof fetch,
  };
}

describe("readWork (evidence.open.post through createApi)", () => {
  it("shows the revision on the server with its text, asked under ductus-protocol 1 for this assignment only", async () => {
    const seen: { headers?: Headers; body?: unknown } = {};
    const read = await readWork(ASSIGNMENT, server(200, opened(), seen));
    expect(read).toEqual({
      kind: "ready", documentId: "doc-izmisljeni-1", revision: 3, snapshot: { hash: HASH, head: null, submitted: false },
      nodes: [{ id: DOC.nodes[0]?.id, type: "paragraph", children: [{ type: "text", text: "Ogledni tekst.", marks: [] }] }],
    });
    expect(seen.headers?.get("ductus-protocol")).toBe("1");
    expect(seen.body).toEqual({ assignmentId: ASSIGNMENT });
  });

  it("never shows a text that does not hash to what the server named", async () => {
    expect(await readWork(ASSIGNMENT, server(200, opened({ documentHash: "0".repeat(64) })))).toEqual({ kind: "unavailable" });
  });

  it("revision 0 and a work not started have nothing to submit", async () => {
    expect(await readWork(ASSIGNMENT, server(200, opened({ currentRevision: 0 })))).toEqual({ kind: "empty" });
    expect(await readWork(ASSIGNMENT, server(409, { status: "not_started" }))).toEqual({ kind: "empty" });
  });

  it("a notice not acknowledged, a signed-out session and anything else are their own places", async () => {
    expect(await readWork(ASSIGNMENT, server(409, { status: "not_accepting" }))).toEqual({ kind: "notice" });
    expect(await readWork(ASSIGNMENT, server(401, { status: "unauthenticated" }))).toEqual({ kind: "signIn" });
    expect(await readWork(ASSIGNMENT, server(503, { status: "unavailable", stage: "context" }))).toEqual({ kind: "unavailable" });
    expect(await readWork(ASSIGNMENT, server(200, { ...opened(), extra: true }))).toEqual({ kind: "unavailable" });
  });
});

describe("textOf", () => {
  it("refuses bytes that are not a document", async () => {
    const bytes = Buffer.from(JSON.stringify({ nodes: [{ type: "image" }] }));
    expect(await textOf(bytes.toString("base64"), createHash("sha256").update(bytes).digest("hex"))).toBeNull();
    expect(await textOf("@@", HASH)).toBeNull();
  });
});

// PREDAJA-NAVOD-CVOR: a work with a source cited as a node must open for submission as any other work does.
describe("a work with inline and block nodes that are not text", () => {
  const SOURCE = "33333333-3333-4333-8333-333333333333";
  const id = (n: number) => `22222222-2222-4222-8222-${String(n).padStart(12, "0")}`;
  const text = (value: string, marks: unknown[] = []) => ({ type: "text", text: value, marks });
  const citation = { type: "citation", sourceId: SOURCE, locator: "9" };
  const sources = [{ id: SOURCE, type: "book", authors: [{ kind: "person", family: "Ogledni", given: "Autor" }], year: 2020, title: "Ogledna knjiga", place: "Zagreb", publisher: "Ogledna naklada" }];
  const readOf = (document: unknown, over: Record<string, unknown> = {}) => {
    const bytes = Buffer.from(JSON.stringify(document), "utf8");
    return readWork(ASSIGNMENT, server(200, opened({ document: bytes.toString("base64"), documentHash: createHash("sha256").update(bytes).digest("hex"), ...over })));
  };
  const nodesOf = async (document: unknown) => {
    const read = await readOf(document);
    if (read.kind !== "ready") throw new Error(`not ready: ${read.kind}`);
    return read.nodes;
  };

  it("one citation node: the work is ready with its revision, and the citation neither joins nor adds words", async () => {
    const doc = { schemaVersion: 2, sources, nodes: [{ id: id(1), type: "paragraph", children: [text("Prva"), citation, text("riječ.")] }] };
    expect(validateVersionedDocument(doc).ok).toBe(true);
    const read = await readOf(doc);
    expect(read).toMatchObject({ kind: "ready", documentId: "doc-izmisljeni-1", revision: 3 });
    const nodes = await nodesOf(doc);
    expect(nodes[0]?.children.map((child) => child.text).join("")).toBe("Prva riječ.");
    expect(wordCount(nodes)).toBe(2);
    expect(wordCount(nodes)).toBe(documentWordCount(doc as never));
  });

  it("says how many different sources are cited: once each, wherever they stand, never one the document does not hold", async () => {
    const other = "44444444-4444-4444-8444-444444444444";
    const cite = (sourceId: string) => ({ type: "citation", sourceId });
    const held = [...sources, { ...sources[0], id: other }, { ...sources[0], id: "55555555-5555-4555-8555-555555555555" }];
    const inBox = { id: id(2), type: "box", children: [{ id: id(3), type: "paragraph", children: [cite(other)] }] };
    const nodes = [{ id: id(1), type: "paragraph", children: [text("Prva"), citation, citation, cite("66666666-6666-4666-8666-666666666666")] }, inBox];
    expect(await readOf({ schemaVersion: 5, sources: held, nodes })).toMatchObject({ kind: "ready", cited: 2 });
    expect(await readOf({ schemaVersion: 5, sources: held, nodes: [] })).not.toHaveProperty("cited");
  });

  it("a paragraph that is only a citation has no words", async () => {
    const nodes = await nodesOf({ schemaVersion: 2, sources, nodes: [{ id: id(1), type: "paragraph", children: [citation] }] });
    expect(wordCount(nodes)).toBe(0);
  });

  it("v3 footnote and cross reference: counted as the server counts them, the footnote's words not at all", async () => {
    const doc = { schemaVersion: 3, sources, nodes: [
      { id: id(1), type: "heading", level: 1, children: [text("Uvod")] },
      { id: id(2), type: "quote", children: [text("Jedan"), { type: "footnote", text: "tri riječi bilješke" }, text("dva"), { type: "crossReference", targetId: id(1) }, { ...citation, via: "Drugi, 2019" }] },
    ] };
    expect(validateVersionedDocument(doc).ok).toBe(true);
    expect(wordCount(await nodesOf(doc))).toBe(documentWordCount(doc as never));
  });

  const v4Nodes = [
    { id: id(1), type: "paragraph", children: [text("Tekst "), text("poveznica", ["bold", { type: "link", href: "https://example.org/" }]), citation, { type: "inlineFormula", tex: "x^2" }, text("kraj")] },
    { id: id(2), type: "orderedItem", children: [text("prva stavka"), citation] },
    { id: id(3), type: "box", kind: "definition", children: [{ id: id(4), type: "paragraph", children: [text("u okviru"), citation] }] },
    { id: id(5), type: "codeBlock", children: [text("kod se ne broji")] },
    { id: id(6), type: "formula", tex: "a+b" },
    { id: id(7), type: "pageBreak" },
    { id: id(8), type: "image", widthPercent: 50, align: "center", landscape: false, title: "Ogledna slika" },
  ];

  it.each([
    [4, validateDocumentV4],
    [5, validateDocumentV5],
  ])("v%i with a citation beside other blocks: ready, with the server's count and the marks by name", async (schemaVersion, validate) => {
    const doc = { schemaVersion, sources, nodes: v4Nodes };
    expect(validate(doc)).toMatchObject({ ok: true });
    const nodes = await nodesOf(doc);
    expect(wordCount(nodes)).toBe(documentWordCountV4(doc as never));
    expect(nodes.map((node) => node.type)).toEqual(["paragraph", "paragraph", "paragraph"]);
    expect(nodes[0]?.children[1]?.marks).toEqual(["bold", "link"]);
  });

  it("fields in the text and in a title do not close the submission and count no words", async () => {
    const children = [{ type: "text", text: "Broj", marks: [] }, { type: "field", field: "wordCount" }, { type: "text", text: "riječi", marks: [] }];
    const doc = { schemaVersion: 5, sources, nodes: [{ id: id(8), type: "heading", level: 1, children }, { id: id(9), type: "paragraph", children }] };
    expect(validateDocumentV5(doc)).toMatchObject({ ok: true });
    const nodes = await nodesOf(doc);
    expect(nodes).toHaveLength(2);
    expect(wordCount(nodes)).toBe(documentWordCountV4(doc as never));
  });

  it("music beside the text does not close the submission and counts no words", async () => {
    const doc = { schemaVersion: 5, sources, nodes: [v4Nodes[0], { id: id(9), type: "music", notation: "abc", source: "X:1\nK:C", caption: "Ogledna ljestvica" }] };
    expect(validateDocumentV5(doc)).toMatchObject({ ok: true });
    const nodes = await nodesOf(doc);
    expect(nodes).toHaveLength(1);
    expect(wordCount(nodes)).toBe(documentWordCountV4(doc as never));
  });

  it("a table beside the text does not close the submission", async () => {
    const nodes = await nodesOf({ schemaVersion: 4, sources, nodes: [v4Nodes[0], { id: id(9), type: "table", rows: [] }] });
    expect(nodes).toHaveLength(1);
  });

  it.each([
    ["an unknown inline node", [{ id: id(1), type: "paragraph", children: [citation, { type: "nepoznato" }] }]],
    ["a text without marks", [{ id: id(1), type: "paragraph", children: [citation, { type: "text", text: "a" }] }]],
    ["a mark without a name", [{ id: id(1), type: "paragraph", children: [text("a", [{ href: "x" }])] }]],
    ["an unknown block", [{ id: id(1), type: "paragraph", children: [citation] }, { id: id(2), type: "nepoznato", children: [] }]],
    ["an unknown node in a box", [{ id: id(1), type: "box", kind: "definition", children: [{ type: "nepoznato", children: [] }] }]],
    ["a node that is no object", [null]],
  ])("%s still keeps the whole work unavailable", async (_name, nodes) => {
    expect(await readOf({ schemaVersion: 4, sources, nodes })).toEqual({ kind: "unavailable" });
  });

  it("a citation does not weaken the check against the server's hash", async () => {
    const doc = { schemaVersion: 2, sources, nodes: [{ id: id(1), type: "paragraph", children: [citation] }] };
    expect(await readOf(doc, { documentHash: "0".repeat(64) })).toEqual({ kind: "unavailable" });
  });
});

describe("oneAtATime: a double click sends one request", () => {
  it("drops a call made while the first is on its way, and sends again after it", async () => {
    let sent = 0;
    let release: () => void = () => undefined;
    const send = oneAtATime(() => { sent += 1; return new Promise<string>((done) => { release = () => done("odgovor"); }); });
    const first = send(undefined);
    expect(await send(undefined)).toBeNull();
    expect(sent).toBe(1);
    release();
    expect(await first).toBe("odgovor");
    const third = send(undefined);
    release();
    await third;
    expect(sent).toBe(2);
  });
});

describe("whileShown: an answer after leaving the page is dropped", () => {
  it("follows an answer while the page is shown, and none once it is gone, even mid-request", async () => {
    const shown = { current: true };
    const followed: string[] = [];
    const follow = whileShown(shown, (answer: string) => { followed.push(answer); });
    let release: () => void = () => undefined;
    const send = oneAtATime(() => new Promise<string>((done) => { release = () => done("predano"); }));

    follow(await Promise.resolve("prvi"));
    const pending = send(undefined);
    shown.current = false; // Back while the submission is on its way
    release();
    follow(await pending);
    expect(followed).toEqual(["prvi"]);
  });

  it("never follows the null of a second click", () => {
    const followed: unknown[] = [];
    whileShown({ current: true }, (answer: unknown) => { followed.push(answer); })(null);
    expect(followed).toEqual([]);
  });
});
