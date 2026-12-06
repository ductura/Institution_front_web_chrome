// ED-D-PRIJEDLOG: the teacher's suggestion carried by the comment list, the client's own refusals
// before anything is sent, and the route call through the generated client (contract 1.244.0). Invented data only.
import { describe, expect, it, vi } from "vitest";

import type { TextAnchor } from "../../packages/editor-core/src/document/collaboration";
import { createSuggestionComment, listComments, threadsFromList } from "./comments";

const T = "aaaaaaaa-0000-4000-8000-000000000001";
const S = "cccccccc-0000-4000-8000-000000000001";
const anchor = (quote: string) => ({
  nodeId: "0f8e2a64-1b3c-4d5e-8f60-718293a4b5c6", quote, prefix: "", suffix: "", startHint: 1, endHint: 6,
});
const row = (extra: Record<string, unknown> = {}) => ({
  threadId: T, commentId: "bbbbbbbb-0000-4000-8000-000000000001", position: 1, authorRole: "teacher", isOwn: false,
  body: "Prijedlog izmjene.", anchor: anchor("prvo"), state: "open", createdWindow: "2026-11-20T10:05:00.000Z", deletedWindow: null,
  kind: "sugg", revision: 2, ...extra,
});
const reply = (extra: Record<string, unknown> = {}) => row({ commentId: "bbbbbbbb-0000-4000-8000-000000000002", position: 2, authorRole: "student", body: "Hvala.", anchor: null, ...extra });

describe("threadsFromList: suggestion on the first comment", () => {
  it("reads id, text and state", () => {
    const [thread] = threadsFromList({ comments: [row({ suggestion: { suggestionId: S, text: "drugo", state: "pending" } })] })!;
    expect(thread!.suggestion).toEqual({ id: S, text: "drugo", state: "pending" });
  });

  it("takes a list without it, or with null, as none", () => {
    expect(threadsFromList({ comments: [row()] })![0]!.suggestion).toBeNull();
    expect(threadsFromList({ comments: [row({ suggestion: null }), reply({ suggestion: null })] })![0]!.suggestion).toBeNull();
  });

  it("refuses a suggestion out of shape or on a reply", () => {
    for (const bad of [
      "drugo",
      { suggestionId: "x", text: "drugo", state: "pending" },
      { suggestionId: S, text: 3, state: "pending" },
      { suggestionId: S, text: "drugo", state: "withdrawn" },
      { suggestionId: S, text: "a".repeat(2001), state: "pending" },
    ]) expect(threadsFromList({ comments: [row({ suggestion: bad })] })).toBeNull();
    expect(threadsFromList({ comments: [row(), reply({ suggestion: { suggestionId: S, text: "drugo", state: "pending" } })] })).toBeNull();
  });
});

describe("createSuggestionComment: refused before sending", () => {
  const fetch = vi.fn(async () => { throw new Error("no request expected"); });
  const options = { fetchImpl: fetch as unknown as typeof globalThis.fetch, baseUrl: "http://localhost" };
  const a = anchor("prvo") as TextAnchor;

  it("a session that ended asks nothing", async () => {
    expect(await createSuggestionComment("d", "x", a, 2, "drugo", () => false, options)).toBe("signedOut");
  });

  it("an empty text, the same text, a bad revision, too long or control characters are invalid", async () => {
    expect(await createSuggestionComment("d", "x", a, 2, "", undefined, options)).toBe("invalid");
    expect(await createSuggestionComment("d", "x", a, 2, "prvo", undefined, options)).toBe("invalid");
    expect(await createSuggestionComment("d", "x", a, 0, "drugo", undefined, options)).toBe("invalid");
    expect(await createSuggestionComment("d", "x", a, 2, "a".repeat(2001), undefined, options)).toBe("invalid");
    expect(await createSuggestionComment("d", "x", a, 2, "dr‮ugo", undefined, options)).toBe("invalid");
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("the route call through the generated client", () => {
  const D = "dddddddd-0000-4000-8000-000000000001";
  const answer = (status: number, body: unknown) => vi.fn(async (_url: string, _init?: RequestInit) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));

  it("a comment with a suggestion goes out with its text and the client does not refuse it", async () => {
    const fetch = answer(200, { id: T });
    const options = { fetchImpl: fetch as unknown as typeof globalThis.fetch, baseUrl: "http://localhost" };
    expect(await createSuggestionComment(D, "Prijedlog izmjene.", anchor("prvo") as TextAnchor, 2, "drugo", undefined, options)).toBe("ok");
    expect(fetch).toHaveBeenCalledOnce();
    const [url, init] = fetch.mock.calls[0]!;
    expect(String(url)).toContain("/api/v1/comments/create");
    expect(JSON.parse(String(init!.body))).toMatchObject({ documentId: D, revision: 2, suggestion: "drugo", anchor: { quote: "prvo" } });
  });

  it("409 is its own answer", async () => {
    const fetch = answer(409, { error: "conflict" });
    const options = { fetchImpl: fetch as unknown as typeof globalThis.fetch, baseUrl: "http://localhost" };
    expect(await createSuggestionComment(D, "x", anchor("prvo") as TextAnchor, 2, "drugo", undefined, options)).toBe("conflict");
  });

  it("a listed comment with a suggestion passes the client and keeps it", async () => {
    const fetch = answer(200, { comments: [row({ suggestion: { suggestionId: S, text: "drugo", state: "pending" } })] });
    const options = { fetchImpl: fetch as unknown as typeof globalThis.fetch, baseUrl: "http://localhost" };
    const result = await listComments(D, undefined, options);
    expect(result.kind).toBe("ok");
    expect(result.kind === "ok" && result.threads[0]!.suggestion).toEqual({ id: S, text: "drugo", state: "pending" });
  });
});
