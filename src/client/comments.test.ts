// Ported from Ductus 0cdb0f1 src/client/comments.test.ts. threadsFromList is
// tested unchanged; the calls go to collaboration.comments.post of the
// contract (/api/v1/comments/<action>) through createApi, so the stubbed
// answers carry the JSON content type, and the last block runs the route's
// vectors on the fake server from @ductura/test-fakes.
import type { AddressInfo } from "node:net";
import { createFakeServer, FAKE_VECTOR_HEADER, VECTORS, type FakeVector } from "@ductura/test-fakes/fake-server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { TextAnchor } from "../../packages/editor-core/src/document/collaboration";

import type { ApiOptions } from "./api";
import {
  changeThreadState, createComment, createGeneralComment, createRevisionComment, createSuggestionComment, listComments, replyComment, threadsFromList,
} from "./comments";

const ORIGIN = "https://ductura.example.invalid";

const T1 = "aaaaaaaa-0000-4000-8000-000000000001";
const T2 = "aaaaaaaa-0000-4000-8000-000000000002";
const anchor = {
  nodeId: "0f8e2a64-1b3c-4d5e-8f60-718293a4b5c6", quote: "knjižnice", prefix: "Gradske ", suffix: " su",
  startHint: 8, endHint: 17,
};
let n = 0;
const row = (threadId: string, position: number, extra: Record<string, unknown> = {}) => ({
  threadId, commentId: `bbbbbbbb-0000-4000-8000-${String(++n).padStart(12, "0")}`, position,
  authorRole: position === 1 ? "teacher" : "student", isOwn: position !== 1, body: `Tekst ${position}`,
  anchor: position === 1 ? anchor : null, state: "answered", createdWindow: "2026-10-18T10:05:00.000Z",
  deletedWindow: null, ...extra,
});

describe("threadsFromList", () => {
  it("groups rows into numbered threads in order", () => {
    const threads = threadsFromList({ comments: [row(T1, 1), row(T1, 2), row(T2, 1, { state: "open" })] })!;
    expect(threads.map((t) => [t.number, t.id, t.state, t.comments.length])).toEqual([
      [1, T1, "answered", 2],
      [2, T2, "open", 1],
    ]);
    expect(threads[0]!.anchor).toEqual(anchor);
    expect(threads[0]!.comments[1]).toMatchObject({ role: "student", isOwn: true, body: "Tekst 2" });
  });

  it("keeps the revision of each thread, and null where the server names none (INT-15)", () => {
    const threads = threadsFromList({ comments: [
      row(T1, 1, { revision: 3 }), row(T1, 2, { revision: 3 }), row(T2, 1, { revision: null }),
    ] })!;
    expect(threads.map((t) => t.revision)).toEqual([3, null]);
    expect(threadsFromList({ comments: [row(T1, 1)] })![0]!.revision).toBeNull();
  });

  it("keeps a thread whose stored anchor is out of shape, without a place", () => {
    const threads = threadsFromList({ comments: [row(T1, 1, { anchor: { ...anchor, extra: 1 } })] })!;
    expect(threads[0]!.anchor).toBeNull();
    expect(threads[0]!.invalidAnchor).toBe(true);
  });

  it("keeps a body with markup as plain text", () => {
    const threads = threadsFromList({ comments: [row(T1, 1, { body: "<script>alert(1)</script>" })] })!;
    expect(threads[0]!.comments[0]!.body).toBe("<script>alert(1)</script>");
  });

  it("keeps a deleted comment at its place, without text, with the window of deletion", () => {
    const deletedWindow = "2026-10-18T11:20:00.000Z";
    const threads = threadsFromList({ comments: [row(T1, 1), row(T1, 2, { body: null, deletedWindow }), row(T1, 3)] })!;
    expect(threads[0]!.comments.map((c) => c.body)).toEqual(["Tekst 1", null, "Tekst 3"]);
    expect(threads[0]!.comments[1]).toMatchObject({ role: "student", isOwn: true, deletedWindow });
  });

  it.each([
    ["not an object", null],
    ["no text and no deletion", { comments: [row(T1, 1, { body: null })] }],
    ["text after deletion", { comments: [row(T1, 1, { deletedWindow: "2026-10-18T11:20:00.000Z" })] }],
    ["bad deletion time", { comments: [row(T1, 1, { body: null, deletedWindow: "jučer" })] }],
    ["no deletion field", { comments: [row(T1, 1, { deletedWindow: undefined })] }],
    ["no list", {}],
    ["unknown role", { comments: [row(T1, 1, { authorRole: "admin" })] }],
    ["unknown state", { comments: [row(T1, 1, { state: "closed" })] }],
    ["reply before its thread", { comments: [row(T1, 2)] }],
    ["gap in positions", { comments: [row(T1, 1), row(T1, 3)] }],
    ["anchor on a reply", { comments: [row(T1, 1), row(T1, 2, { anchor })] }],
    ["thread opened twice", { comments: [row(T1, 1), row(T2, 1), row(T1, 1)] }],
    ["bad id", { comments: [row("x", 1)] }],
    ["bad time", { comments: [row(T1, 1, { createdWindow: "jučer" })] }],
    ["revision zero", { comments: [row(T1, 1, { revision: 0 })] }],
    ["revision as text", { comments: [row(T1, 1, { revision: "1" })] }],
    ["fractional revision", { comments: [row(T1, 1, { revision: 1.5 })] }],
    ["reply on another revision than its thread", { comments: [row(T1, 1, { revision: 1 }), row(T1, 2, { revision: 2 })] }],
  ])("refuses the whole list: %s", (_name, value) => {
    expect(threadsFromList(value)).toBeNull();
  });
});

describe("kind of a thread (D43)", () => {
  it("keeps the kind of each thread and null where the server names none", () => {
    const threads = threadsFromList({ comments: [
      row(T1, 1, { kind: "must" }), row(T1, 2, { kind: "must" }), row(T2, 1),
    ] })!;
    expect(threads.map((t) => t.kind)).toEqual(["must", null]);
  });
  it.each(["urgent", 3, ""])("refuses the whole list for the kind %s", (kind) => {
    expect(threadsFromList({ comments: [row(T1, 1, { kind })] })).toBeNull();
  });
});

/**
 * ED-OGL-18-MJESTO-SRV: from API 1.429.0 every comment of the list carries `place`, the title or the whole
 * node a thread stands on. An answer the extract does not know in full is refused, so the whole list was lost.
 */
describe("comments with a place (API 1.429.0)", () => {
  const quote = "Uvod u rad";
  const title = { type: "title", quote };
  const node = { type: "node", nodeId: anchor.nodeId, quote };
  // Every field the server sends for a comment, as its list handler builds the row.
  const full = (threadId: string, position: number, extra: Record<string, unknown> = {}) => row(threadId, position, {
    revision: 3, kind: null, round: 1, mandatory: false, confirmed: false, also: [], suggestion: null, place: null, ...extra,
  });
  const list = (comments: unknown[]) => listComments("doc-1", () => true, {
    baseUrl: ORIGIN,
    fetchImpl: (async () => new Response(JSON.stringify({ comments }), {
      status: 200, headers: { "content-type": "application/json" },
    })) as typeof fetch,
  });

  it("lists comments whose place is null", async () => {
    const outcome = await list([full(T1, 1), full(T1, 2), full(T2, 1, { anchor: null })]);
    expect(outcome).toMatchObject({ kind: "ok", threads: [{ id: T1, anchor }, { id: T2, anchor: null }] });
  });

  it.each([["the title", title], ["a whole node", node], ["a node without text", { ...node, quote: "" }]])(
    "shows a thread on %s with its replies, without a text anchor", async (_name, place) => {
      const outcome = await list([full(T1, 1, { anchor: null, place }), full(T1, 2), full(T2, 1)]);
      if (outcome.kind !== "ok") throw new Error(outcome.kind);
      expect(outcome.threads[0]!.place).toEqual(place);
      expect(outcome.threads.map((t) => [t.number, t.id, t.anchor, t.comments.map((c) => c.body)])).toEqual([
        [1, T1, null, ["Tekst 1", "Tekst 2"]],
        [2, T2, anchor, ["Tekst 1"]],
      ]);
    });

  it("shows a thread on a place whose first comment was deleted", async () => {
    const deletedWindow = "2026-10-18T11:20:00.000Z";
    const outcome = await list([full(T1, 1, { anchor: null, place: title, body: null, deletedWindow }), full(T1, 2)]);
    expect(outcome).toMatchObject({ kind: "ok", threads: [{ anchor: null, place: title, comments: [{ body: null }, { body: "Tekst 2" }] }] });
  });

  it("refuses ambiguous or malformed places even when reading the rows directly", () => {
    const placed = (place: unknown) => full(T1, 1, { anchor: null, place });
    for (const bad of [{ ...title, quote: "" }, { ...node, nodeId: "broken" }, { ...node, quote: "🌊".repeat(501) },
      { ...title, extra: true }, { ...node, quote: "\ud800" }]) {
      expect(threadsFromList({ comments: [placed(bad)] })).toBeNull();
    }
    const limit = { ...title, quote: "🌊".repeat(500) };
    expect(threadsFromList({ comments: [placed(limit)] })?.[0]?.place).toEqual(limit);
    expect(threadsFromList({ comments: [full(T1, 1, { place: title })] })).toBeNull();
    expect(threadsFromList({ comments: [placed(node), full(T1, 2, { place: title })] })).toBeNull();
  });

  it("reads the list of an older server, which sends no place", async () => {
    const older = [full(T1, 1), full(T1, 2)].map(({ place: _place, ...rest }: Record<string, unknown>) => rest);
    expect(await list(older)).toMatchObject({ kind: "ok", threads: [{ id: T1, anchor }] });
  });

  it.each([["another type", { type: "page", quote }], ["a title without a quote", { type: "title" }],
    ["an extra field", { ...title, extra: 1 }]])("refuses a place out of the contract: %s", async (_name, place) => {
    expect(await list([full(T1, 1, { anchor: null, place })])).toEqual({ kind: "unavailable" });
  });
});

describe("createGeneralComment (D49)", () => {
  it("sends anchor null, with the revision only when given", async () => {
    const sent: Record<string, unknown>[] = [];
    const fetchImpl = (async (_u: unknown, init?: RequestInit) => {
      sent.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify({ id: "bbbbbbbb-0000-4000-8000-0000000000aa" }), { status: 200, headers: { "content-type": "application/json" } });
    }) as typeof fetch;
    const options = { baseUrl: ORIGIN, fetchImpl };
    expect(await createGeneralComment("doc-1", "Opća primjedba.", undefined, () => true, options)).toBe("ok");
    expect(await createGeneralComment("doc-1", "Opća primjedba.", 2, () => true, options)).toBe("ok");
    expect(sent).toEqual([
      { documentId: "doc-1", body: "Opća primjedba.", anchor: null },
      { documentId: "doc-1", body: "Opća primjedba.", anchor: null, revision: 2 },
    ]);
  });
  it("sends nothing for a bad revision or an ended session", async () => {
    expect(await createGeneralComment("d", "x", 0)).toBe("invalid");
    expect(await createGeneralComment("d", "x", undefined, () => false)).toBe("signedOut");
  });
});

describe("listComments and replyComment", () => {
  // The page's own origin and fetch, as the components call these functions.
  beforeEach(() => vi.stubGlobal("location", { origin: ORIGIN }));
  afterEach(() => vi.unstubAllGlobals());

  const answer = (status: number, body?: unknown) =>
    vi.stubGlobal("fetch", vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), {
      status, headers: body === undefined ? {} : { "content-type": "application/json" },
    })));

  it("posts only the document id and maps the answers", async () => {
    answer(200, { comments: [row(T1, 1)] });
    expect((await listComments("doc-1")).kind).toBe("ok");
    const [url, init] = vi.mocked(fetch).mock.calls[0]!;
    expect(String(url)).toBe(`${ORIGIN}/api/v1/comments/list`);
    expect(JSON.parse(String(init!.body))).toEqual({ documentId: "doc-1" });

    answer(403);
    expect(await listComments("doc-1")).toEqual({ kind: "forbidden" });
    answer(401);
    expect(await listComments("doc-1")).toEqual({ kind: "signedOut" });
    answer(200, { comments: [row(T1, 2)] });
    expect(await listComments("doc-1")).toEqual({ kind: "unavailable" });
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    expect(await listComments("doc-1")).toEqual({ kind: "unavailable" });
  });

  it("sends a reply in NFC with the thread id alone", async () => {
    answer(200, { id: T2 });
    expect(await replyComment(T1, "Hvala, dopunit ču.")).toBe("ok");
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0]![1]!.body))).toEqual({ threadId: T1, body: "Hvala, dopunit ču." });
    for (const [status, outcome] of [[401, "signedOut"], [403, "forbidden"], [409, "conflict"], [422, "invalid"], [503, "unavailable"]] as const) {
      answer(status);
      expect(await replyComment(T1, "Da.")).toBe(outcome);
    }
  });

  it("opens a thread with the document, the body in NFC and the anchor alone", async () => {
    answer(200, { id: T2 });
    expect(await createComment("doc-1", "Dodaj izvor.", anchor as TextAnchor)).toBe("ok");
    const [url, init] = vi.mocked(fetch).mock.calls[0]!;
    expect(String(url)).toBe(`${ORIGIN}/api/v1/comments/create`);
    expect(JSON.parse(String(init!.body))).toEqual({ documentId: "doc-1", body: "Dodaj izvor.", anchor });
    for (const [status, outcome] of [[401, "signedOut"], [403, "forbidden"], [422, "invalid"], [503, "unavailable"]] as const) {
      answer(status);
      expect(await createComment("doc-1", "Da.", anchor as TextAnchor)).toBe(outcome);
    }
  });

  it("opens a thread on the revision shown, anchored or general (INT-15)", async () => {
    answer(200, { id: T2 });
    expect(await createRevisionComment("doc-1", "Dodaj izvor.", anchor as TextAnchor, 1)).toBe("ok");
    const [url, init] = vi.mocked(fetch).mock.calls[0]!;
    expect(String(url)).toBe(`${ORIGIN}/api/v1/comments/create`);
    expect(JSON.parse(String(init!.body))).toEqual({ documentId: "doc-1", body: "Dodaj izvor.", anchor, revision: 1 });
    answer(200, { id: T2 });
    expect(await createRevisionComment("doc-1", "Općenito.", null, 2)).toBe("ok");
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0]![1]!.body))).toEqual({
      documentId: "doc-1", body: "Općenito.", anchor: null, revision: 2,
    });
    for (const [status, outcome] of [[401, "signedOut"], [403, "forbidden"], [409, "unavailable"], [422, "invalid"], [503, "unavailable"]] as const) {
      answer(status);
      expect(await createRevisionComment("doc-1", "Da.", anchor as TextAnchor, 1)).toBe(outcome);
    }
  });

  it.each(["must", "sugg", "q", "praise"] as const)("sends and reads the teacher's %s category with its revision", async (kind) => {
    const created = vi.fn();
    for (const target of [null, anchor as TextAnchor]) {
      answer(200, { id: T2 });
      expect(await createRevisionComment("doc-1", "Primjedba.", target, 2, undefined, {}, created, kind)).toBe("ok");
      expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0]![1]!.body))).toEqual({
        documentId: "doc-1", body: "Primjedba.", anchor: target, revision: 2, kind,
      });
      answer(200, { comments: [row(T2, 1, { kind, revision: 2, anchor: target })] });
      expect(await listComments("doc-1")).toMatchObject({ kind: "ok", threads: [{ id: T2, kind, anchor: target, revision: 2 }] });
    }
    expect(created.mock.calls).toEqual([[T2], [T2]]);
  });

  it("keeps the selected category on a replacement and does not retry a refused category as an untyped write", async () => {
    const created = vi.fn();
    const publish = () => createSuggestionComment("doc-1", "Dopunite.", anchor as TextAnchor, 2, "vrta", undefined, {}, created, "must");
    answer(422);
    expect(await publish()).toBe("invalid");
    expect(fetch).toHaveBeenCalledOnce();
    expect(created).not.toHaveBeenCalled();
    answer(200, { id: T2 });
    expect(await publish()).toBe("ok");
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0]![1]!.body))).toEqual({
      documentId: "doc-1", body: "Dopunite.", anchor, revision: 2, kind: "must", suggestion: "vrta",
    });
    expect(created).toHaveBeenCalledExactlyOnceWith(T2);
  });

  it("rejects unknown categories before making either request", async () => {
    answer(200, { id: T2 });
    for (const bad of ["", "urgent", null] as never[]) {
      expect(await createRevisionComment("doc-1", "Da.", null, 2, undefined, {}, undefined, bad)).toBe("invalid");
      expect(await createSuggestionComment("doc-1", "Da.", anchor as TextAnchor, 2, "vrta", undefined, {}, undefined, bad)).toBe("invalid");
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it("returns the created thread to the plan only on a successful write", async () => {
    const created = vi.fn();
    const publish = () => createRevisionComment("doc-1", "Općenito.", null, 2, () => true, {}, created);
    answer(403);
    expect(await publish()).toBe("forbidden");
    expect(created).not.toHaveBeenCalled();
    answer(200, { id: T2 });
    expect(await publish()).toBe("ok");
    expect(created).toHaveBeenCalledExactlyOnceWith(T2);
  });

  it("sends no thread without a revision the contract takes", async () => {
    answer(200, { id: T2 });
    for (const revision of [0, -1, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1]) {
      expect(await createRevisionComment("doc-1", "Da.", anchor as TextAnchor, revision)).toBe("invalid");
    }
    expect(await createRevisionComment("doc-1", "Da.", anchor as TextAnchor, 1, () => false)).toBe("signedOut");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("resolves and reopens a thread by its id, 204 being success", async () => {
    answer(204);
    expect(await changeThreadState(T1, "resolve")).toBe("ok");
    expect(String(vi.mocked(fetch).mock.calls[0]![0])).toBe(`${ORIGIN}/api/v1/comments/resolve`);
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0]![1]!.body))).toEqual({ threadId: T1 });
    answer(204);
    expect(await changeThreadState(T1, "reopen")).toBe("ok");
    expect(String(vi.mocked(fetch).mock.calls[0]![0])).toBe(`${ORIGIN}/api/v1/comments/reopen`);
    for (const [status, outcome] of [[200, "unavailable"], [401, "signedOut"], [403, "forbidden"], [409, "conflict"], [503, "unavailable"]] as const) {
      answer(status);
      expect(await changeThreadState(T1, "resolve")).toBe(outcome);
    }
  });

  it("sends nothing once the session of the page has ended (F-093)", async () => {
    answer(200, { id: T2 });
    expect(await createComment("doc-1", "Da.", anchor as TextAnchor, () => false)).toBe("signedOut");
    expect(await changeThreadState(T1, "resolve", () => false)).toBe("signedOut");
    expect(await replyComment(T1, "Da.", () => false)).toBe("signedOut");
    expect(await listComments("doc-1", () => false)).toEqual({ kind: "signedOut" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("refuses input the contract refuses before any request, as the route's 422", async () => {
    answer(200, { id: T2 });
    expect(await replyComment(T1, "   ")).toBe("invalid");
    expect(await createComment("doc-1", "Da.", { ...anchor, extra: 1 } as unknown as TextAnchor)).toBe("invalid");
    expect(await changeThreadState("x", "resolve")).toBe("invalid");
    expect(await listComments("")).toEqual({ kind: "unavailable" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("an answer outside the contract is unavailable, never success", async () => {
    answer(200, { id: T2, extra: 1 });
    expect(await replyComment(T1, "Da.")).toBe("unavailable");
    answer(200, { comments: [{ ...row(T1, 1), extra: 1 }] });
    expect(await listComments("doc-1")).toEqual({ kind: "unavailable" });
  });
});

describe("the route's vectors on the fake server", () => {
  const server = createFakeServer();
  let baseUrl = "";
  beforeAll(async () => {
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((done) => server.close(() => done())));

  const vector = (name: string) => {
    const found = VECTORS.find((v) => v.route === "collaboration.comments.post" && v.name === name);
    if (found === undefined) throw new Error(`no vector ${name}`);
    return found;
  };
  /** createApi over the fake server answering with the named vector, with what a browser adds (cookie, Origin). */
  const through = (v: FakeVector, sent: string[] = []): ApiOptions => ({
    baseUrl,
    fetchImpl: (input, init) => {
      sent.push(String(init?.body));
      const headers = new Headers(init?.headers);
      for (const [name, value] of Object.entries(v.request.headers ?? {})) if (name !== "content-length") headers.set(name, value);
      headers.set(FAKE_VECTOR_HEADER, v.name);
      return fetch(input, { ...init, headers });
    },
  });
  const body = (v: FakeVector) => v.request.body as Record<string, unknown>;

  it("lists the threads of the listed vector", async () => {
    const v = vector("listed");
    const outcome = await listComments(String(body(v).documentId), () => true, through(v));
    expect(outcome.kind).toBe("ok");
    expect(outcome.kind === "ok" && outcome.threads).toEqual(threadsFromList(v.response.body));
  });

  it("creates, replies and resolves, sending exactly the vector's body", async () => {
    const created = vector("created");
    const sent: string[] = [];
    const c = body(created);
    // test-fakes 5.0.0 names the revision the teacher was reading (a revision comment); older vectors name none
    // (the plain create, on the work as it stands). Each is sent by the call that makes exactly that body.
    const outcome = typeof c.revision === "number"
      ? await createRevisionComment(String(c.documentId), String(c.body), c.anchor as TextAnchor, c.revision, () => true, through(created, sent))
      : await createComment(String(c.documentId), String(c.body), c.anchor as TextAnchor, () => true, through(created, sent));
    expect(outcome).toBe("ok");
    const replied = vector("replied");
    const r = body(replied);
    expect(await replyComment(String(r.threadId), String(r.body), () => true, through(replied, sent))).toBe("ok");
    const resolved = vector("resolved");
    expect(await changeThreadState(String(body(resolved).threadId), "resolve", () => true, through(resolved, sent))).toBe("ok");
    expect(sent.map((text) => JSON.parse(text))).toEqual([c, r, body(resolved)]);
  });

  it.each([
    ["unauthorized", "signedOut"], ["forbidden", "forbidden"], ["origin-mismatch", "forbidden"], ["cross-site", "forbidden"],
  ] as const)("resolve answered by %s is %s", async (name, outcome) => {
    const v = vector(name);
    expect(await changeThreadState(String(body(v).threadId), "resolve", () => true, through(v))).toBe(outcome);
  });

  it("a reply answered by conflict is conflict", async () => {
    const v = vector("conflict");
    expect(await replyComment(String(body(v).threadId), String(body(v).body), () => true, through(v))).toBe("conflict");
  });

  it("a list answered by unavailable is unavailable", async () => {
    const v = vector("unavailable");
    expect(await listComments(String(body(v).documentId), () => true, through(v))).toEqual({ kind: "unavailable" });
  });
});

describe("checking the visible text at comment creation", () => {
  const commentState = { documentId: "d1", revision: 3, hash: "a".repeat(64), submitted: false };
  it.each([true, false])("guards versioned comments and proposals without retry on conflict, submitted %s", async submitted => {
    const read: (string | null)[] = [];
    const fetchImpl: typeof fetch = async (_, init) => {
      read.push(new Headers(init?.headers).get("ductus-shown-state"));
      return Response.json({ error: "conflict", code: "conflict", messageKey: "errors.conflict", status: 409, requestId: T1 }, { status: 409 });
    };
    const options = { baseUrl: ORIGIN, fetchImpl, commentState: { ...commentState, submitted } };
    expect(await createRevisionComment("d1", "Pojasnite.", null, 3, undefined, options)).toBe("conflict");
    expect(await createSuggestionComment("d1", "Tekst", anchor as TextAnchor, 3, "Zamjena", undefined, options)).toBe("conflict");
    await listComments("d1", undefined, options);
    const expected = (submitted ? "submitted:" : "live:") + commentState.hash;
    expect(read).toEqual([expected, expected, null]);
  });
  it("refuses a stale or malformed confirmation before sending", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    for (const invalid of [{ documentId: "d2" }, { revision: 4 }, { hash: "short" }]) {
      const options = { baseUrl: ORIGIN, fetchImpl, commentState: { ...commentState, ...invalid } };
      expect(await createRevisionComment("d1", "Pojasnite.", null, 3, undefined, options)).toBe("invalid");
      expect(await createSuggestionComment("d1", "Tekst", anchor as TextAnchor, 3, "Zamjena", undefined, options)).toBe("invalid");
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
