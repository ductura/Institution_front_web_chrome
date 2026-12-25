// PORUKE-WEB: the conversations client through the real generated client (createApi, contract check included),
// answered with the vectors PORUKE-SRV publishes for its routes. Every refusal is a state of its own, never an empty list.
import { describe, expect, it } from "vitest";

import { createApi } from "./api";
import {
  markConversationRead, MAX_TEXT, normalizeText, noteShown, readConversations, readMessages, sendMessage, startConversation, textProblem, titleProblem,
} from "./messages";
import vectors from "./migration-contract-vectors.generated.json" with { type: "json" };

type Vector = { route: string; name: string; response: { status: number; body?: unknown; contentType?: string } };
const all = vectors as unknown as Vector[];
const vector = (route: string, name: string) => {
  const found = all.find((v) => v.route === route && v.name === name);
  if (found === undefined) throw new Error(`no vector ${route} ${name}`);
  return found.response;
};

const C1 = "00000000-0000-4000-8000-0000003510c1";
const OTHER = "00000000-0000-4000-8000-0000003510a2";

/** A client whose every request is answered with one response; the requests are recorded. */
function answering(response: { status: number; body?: unknown }) {
  const seen: { method: string; url: string; body: string | null }[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    seen.push({ method: init?.method ?? "GET", url: String(input), body: typeof init?.body === "string" ? init.body : null });
    if (response.status === 204) return new Response(null, { status: 204 });
    return new Response(JSON.stringify(response.body ?? {}), { status: response.status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return { call: createApi({ baseUrl: "https://app.test", fetchImpl }), seen };
}

describe("readConversations", () => {
  it("reads a page of direct and group conversations exactly as the server sends it", async () => {
    const answer = vector("messages.conversations.get", "direct-and-group");
    const read = await readConversations(answering(answer).call);
    expect(read).toEqual({ kind: "ok", page: answer.body });
  });
  it("an empty page is a list, a 401 is signed out, a 503 unavailable, never an empty list", async () => {
    expect(await readConversations(answering(vector("messages.conversations.get", "no-conversations")).call)).toEqual({ kind: "ok", page: { conversations: [], nextBefore: null } });
    expect(await readConversations(answering({ status: 401, body: { error: "unauthorized", code: "unauthorized" } }).call)).toEqual({ kind: "signedOut" });
    expect(await readConversations(answering({ status: 503, body: { error: "unavailable", code: "unavailable" } }).call)).toEqual({ kind: "unavailable" });
  });
  it("an answer outside the contract is unavailable", async () => {
    expect(await readConversations(answering({ status: 200, body: { conversations: [{ conversationId: C1 }], nextBefore: null } }).call)).toEqual({ kind: "unavailable" });
  });
  it("passes the cursor and refuses a malformed one without a request", async () => {
    const { call, seen } = answering(vector("messages.conversations.get", "next-page"));
    expect((await readConversations(call, C1)).kind).toBe("ok");
    expect(seen[0]?.url).toContain(`before=${C1}`);
    const bad = answering(vector("messages.conversations.get", "next-page"));
    expect(await readConversations(bad.call, "neispravno")).toEqual({ kind: "notFound" });
    expect(bad.seen).toEqual([]);
  });
});

describe("readMessages", () => {
  it("reads the messages of a conversation, newest first as sent", async () => {
    const answer = vector("messages.conversation-messages.get", "newest-first");
    expect(await readMessages(answering(answer).call, C1)).toEqual({ kind: "ok", page: answer.body });
  });
  it("refuses an answer for another conversation; the case of the letters does not matter", async () => {
    const answer = vector("messages.conversation-messages.get", "newest-first");
    expect(await readMessages(answering(answer).call, OTHER)).toEqual({ kind: "unavailable" });
    expect((await readMessages(answering(answer).call, C1.toUpperCase())).kind).toBe("ok");
  });
  it("someone else's conversation is the same 404 as an unknown one: not found, not empty", async () => {
    expect(await readMessages(answering(vector("messages.conversation-messages.get", "not-a-member")).call, C1)).toEqual({ kind: "notFound" });
    expect(await readMessages(answering(vector("messages.conversation-messages.get", "not-found")).call, C1)).toEqual({ kind: "notFound" });
  });
  it("a malformed id asks nothing", async () => {
    const { call, seen } = answering(vector("messages.conversation-messages.get", "newest-first"));
    expect(await readMessages(call, "../conversations")).toEqual({ kind: "notFound" });
    expect(seen).toEqual([]);
  });
});

describe("sendMessage", () => {
  it("writes the text as it is (line breaks kept) and returns the message", async () => {
    const answer = vector("messages.conversation-messages.post", "write-multiline");
    const { call, seen } = answering(answer);
    const sent = await sendMessage(call, C1, "Prvi red.\nDrugi red.");
    expect(sent).toEqual({ kind: "sent", value: (answer.body as { message: unknown }).message });
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ method: "POST" });
    expect(JSON.parse(seen[0]?.body ?? "{}")).toEqual({ body: "Prvi red.\nDrugi red.", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) });
  });
  it("tells a refusal of the text, of the member, of the rate and an unclear outcome apart", async () => {
    expect(await sendMessage(answering(vector("messages.conversation-messages.post", "body-over-4000")).call, C1, "x")).toEqual({ kind: "invalid" });
    expect(await sendMessage(answering(vector("messages.conversation-messages.post", "not-a-member")).call, C1, "x")).toEqual({ kind: "notFound" });
    expect(await sendMessage(answering(vector("messages.conversation-messages.post", "too-many-attempts")).call, C1, "x")).toEqual({ kind: "tooMany" });
    expect(await sendMessage(answering(vector("messages.conversation-messages.post", "unavailable")).call, C1, "x")).toEqual({ kind: "unknown" });
    // (Another text: after the unknown answer above, the same one would carry `unconfirmed`.)
    // 403 is the server's guard (origin, cross-site): refused before anything was written, never "may have arrived".
    expect(await sendMessage(answering(vector("messages.conversation-messages.post", "cross-site")).call, C1, "y")).toEqual({ kind: "refused" });
    expect(await sendMessage(answering(vector("messages.conversation-messages.post", "origin-missing")).call, C1, "y")).toEqual({ kind: "refused" });
    expect(await sendMessage(answering(vector("messages.conversation-messages.post", "unauthorized")).call, C1, "y")).toEqual({ kind: "signedOut" });
  });
  it("a blank, too long or hidden-character text never leaves the browser", async () => {
    for (const text of ["   \n ", "a".repeat(MAX_TEXT + 1), "nevidljivo\u200b", "zvono\u0007"]) {
      const { call, seen } = answering(vector("messages.conversation-messages.post", "write"));
      expect(await sendMessage(call, C1, text)).toEqual({ kind: "invalid" });
      expect(seen).toEqual([]);
    }
  });
});

describe("startConversation", () => {
  it("sends the other members once each, without a title for a direct conversation", async () => {
    const answer = vector("messages.conversations.post", "start-direct");
    const { call, seen } = answering(answer);
    const started = await startConversation(call, { participantIds: [OTHER, OTHER.toUpperCase()], title: null, body: "Dobar dan." });
    expect(started).toEqual({ kind: "sent", value: answer.body });
    expect(JSON.parse(seen[0]?.body ?? "{}")).toEqual({ participantIds: [OTHER], body: "Dobar dan.", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) });
  });
  it("sends a group's title", async () => {
    const { call, seen } = answering(vector("messages.conversations.post", "start-group-with-title"));
    await startConversation(call, { participantIds: [OTHER, "00000000-0000-4000-8000-0000003510a3"], title: "Dogovor oko termina", body: "Dobar dan." });
    expect(JSON.parse(seen[0]?.body ?? "{}")).toMatchObject({ title: "Dogovor oko termina" });
  });
  it("a recipient of another institution is the server's 404: not found, nothing started", async () => {
    expect(await startConversation(answering({ status: 404, body: { error: "not_found", code: "not_found" } }).call, { participantIds: [OTHER], body: "x" })).toEqual({ kind: "notFound" });
  });
  it("no recipient, too many, a bad id or a bad title never leave the browser", async () => {
    const tooMany = Array.from({ length: 100 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
    for (const start of [
      { participantIds: [], body: "x" }, { participantIds: tooMany, body: "x" }, { participantIds: ["nije-id"], body: "x" },
      { participantIds: [OTHER], title: "a".repeat(121), body: "x" }, { participantIds: [OTHER], title: "  ", body: "x" },
    ]) {
      const { call, seen } = answering(vector("messages.conversations.post", "start-direct"));
      expect(await startConversation(call, start)).toEqual({ kind: "invalid" });
      expect(seen).toEqual([]);
    }
  });
});

describe("markConversationRead", () => {
  it("204 is marked; someone else's conversation is not found", async () => {
    expect(await markConversationRead(answering({ status: 204 }).call, C1)).toEqual({ kind: "marked" });
    expect(await markConversationRead(answering({ status: 404, body: { error: "not_found", code: "not_found" } }).call, C1)).toEqual({ kind: "notFound" });
  });
});

describe("text checks", () => {
  it("count characters, not UTF-16 units, and keep a line break", () => {
    expect(textProblem("😀".repeat(MAX_TEXT))).toBeNull();
    expect(textProblem("😀".repeat(MAX_TEXT + 1))).toBe("tooLong");
    expect(textProblem("Prvi red.\nDrugi red.")).toBeNull();
    expect(textProblem("\u202emaskirano")).toBe("badCharacter");
    expect(textProblem("a\uD800b")).toBe("badCharacter");
  });
  it("a title takes no line break", () => {
    expect(titleProblem("Grupa A")).toBeNull();
    expect(titleProblem("Grupa\nA")).toBe("badCharacter");
    expect(titleProblem("Grupa\uD800")).toBe("badCharacter");
    expect(titleProblem("Grupa 😀")).toBeNull();
  });
  it("normalizes line endings of another system", () => {
    expect(normalizeText("a\r\nb\rc")).toBe("a\nb\nc");
  });
});

describe("requestKey", () => {
  const LOST = { status: 503, body: { error: "unavailable", code: "unavailable" } };
  const keyOf = async (send: (call: ReturnType<typeof answering>["call"]) => Promise<unknown>, response: { status: number; body?: unknown }) => {
    const { call, seen } = answering(response);
    await send(call);
    return (JSON.parse(seen[0]?.body ?? "{}") as { requestKey?: string }).requestKey;
  };
  it.each([
    ["a message", "messages.conversation-messages.post", "write", (text: string) => (call: ReturnType<typeof answering>["call"]) => sendMessage(call, C1, text)],
    ["a new conversation", "messages.conversations.post", "start-direct", (text: string) => (call: ReturnType<typeof answering>["call"]) => startConversation(call, { participantIds: [OTHER], body: text })],
  ] as const)("%s repeats its key until the outcome is known; another text or a final answer takes a new one", async (_, route, name, send) => {
    const first = await keyOf(send("Prvi pokušaj."), LOST);
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(await keyOf(send("Prvi pokušaj."), LOST)).toBe(first);
    const other = await keyOf(send("Drugi tekst."), LOST);
    expect(other).not.toBe(first);
    expect(await keyOf(send("Drugi tekst."), vector(route, name))).toBe(other);
    expect(await keyOf(send("Drugi tekst."), vector(route, name))).not.toBe(other);
  });

  it("says the outcome is unknown when a 429 follows a lost answer, never that nothing was sent", async () => {
    const limited = answering(vector("messages.conversation-messages.post", "too-many-attempts")).call;
    expect(await sendMessage(limited, C1, "Izgubljen odgovor.")).toEqual({ kind: "tooMany" });
    await sendMessage(answering(LOST).call, C1, "Izgubljen odgovor.");
    expect(await sendMessage(limited, C1, "Izgubljen odgovor.")).toEqual({ kind: "unknown" });
  });

  it.each([[400, "invalid_input", "invalid"], [401, "unauthorized", "signedOut"], [403, "forbidden", "refused"], [404, "not_found", "notFound"], [422, "invalid_input", "invalid"]])("marks a %i that follows a lost answer", async (status, code, kind) => {
    const refused = { status, body: { error: code, code } };
    const text = `Izgubljen odgovor, ${status}.`;
    expect(await sendMessage(answering(refused).call, C1, text)).toEqual({ kind });
    await sendMessage(answering(LOST).call, C1, text);
    expect(await sendMessage(answering(refused).call, C1, text)).toEqual({ kind, unconfirmed: true });
    const start = { participantIds: [OTHER], body: text };
    await startConversation(answering(LOST).call, start);
    expect(await startConversation(answering(refused).call, start)).toEqual({ kind, unconfirmed: true });
  });
});

describe("the same text written twice", () => {
  const ME = "00000000-0000-4000-8000-0000003510a1";
  type Stored = { messageId: string; conversationId: string; senderId: string; body: string; createdAt: string };
  /** A server that keeps one message for each key. `lose` answers the next write with a 503, after writing it or before. */
  function server() {
    const stored: Stored[] = [];
    const byKey = new Map<string, Stored>();
    let lose: "after" | "before" | null = null;
    const fetchImpl = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      const { body, requestKey } = JSON.parse(String(init?.body)) as { body: string; requestKey: string };
      const lost = lose;
      lose = null;
      const answer = (status: number, value: unknown) => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });
      if (lost === "before") return answer(503, { error: "unavailable", code: "unavailable" });
      let message = byKey.get(requestKey);
      if (message === undefined) {
        const n = stored.length + 1;
        message = { messageId: `00000000-0000-4000-8000-0000003520${String(n).padStart(2, "0")}`, conversationId: C1, senderId: ME, body, createdAt: `2026-12-14T09:00:${String(n).padStart(2, "0")}.000Z` };
        stored.push(message);
        byKey.set(requestKey, message);
      }
      return lost === "after" ? answer(503, { error: "unavailable", code: "unavailable" }) : answer(201, { message });
    }) as typeof fetch;
    const call = createApi({ baseUrl: "https://app.test", fetchImpl });
    const screen = new Set<string>();
    return {
      texts: () => stored.map((m) => m.body),
      lose: (when: "after" | "before") => { lose = when; },
      /** The thread is read again: what is stored is now on the page. */
      refresh: () => { noteShown(C1, stored, ME); for (const m of stored) screen.add(m.messageId); },
      send: async (text: string) => {
        const outcome = await sendMessage(call, C1, text, new Set(screen));
        if (outcome.kind === "sent") screen.add(outcome.value.messageId);
        return outcome.kind;
      },
    };
  }

  it("a lost \"Da\" that the thread showed since does not swallow the \"Da\" written later", async () => {
    const s = server();
    s.lose("after");
    expect(await s.send("Da")).toBe("unknown");
    s.refresh();
    expect(await s.send("Vidimo se u utorak.")).toBe("sent");
    expect(await s.send("Hvala.")).toBe("sent");
    expect(await s.send("Da")).toBe("sent");
    expect(s.texts()).toEqual(["Da", "Vidimo se u utorak.", "Hvala.", "Da"]);
  });

  it("a \"Da\" that never arrived is written once", async () => {
    const s = server();
    s.lose("before");
    expect(await s.send("Da")).toBe("unknown");
    s.refresh();
    expect(await s.send("Hvala.")).toBe("sent");
    expect(await s.send("Da")).toBe("sent");
    expect(s.texts()).toEqual(["Hvala.", "Da"]);
  });

  it("sent again at once, before the thread showed the first, it stays one message", async () => {
    const s = server();
    s.lose("after");
    expect(await s.send("Da")).toBe("unknown");
    expect(await s.send("Da")).toBe("sent");
    expect(s.texts()).toEqual(["Da"]);
  });

  it("sent again after the thread showed the first, it is a second message", async () => {
    const s = server();
    s.lose("after");
    expect(await s.send("Da")).toBe("unknown");
    s.refresh();
    expect(await s.send("Da")).toBe("sent");
    expect(s.texts()).toEqual(["Da", "Da"]);
  });

  it("an older \"Da\" already on the page does not settle the lost one", async () => {
    const s = server();
    expect(await s.send("Da")).toBe("sent");
    s.lose("after");
    expect(await s.send("Da")).toBe("unknown");
    // The refresh that ends now was answered before the second message was stored.
    noteShown(C1, [{ messageId: "00000000-0000-4000-8000-000000352001", senderId: ME, body: "Da" }], ME);
    expect(await s.send("Da")).toBe("sent");
    expect(s.texts()).toEqual(["Da", "Da"]);
  });

  it("the same text of the other person does not settle the lost one", async () => {
    const s = server();
    s.lose("after");
    expect(await s.send("Da")).toBe("unknown");
    noteShown(C1, [{ messageId: "00000000-0000-4000-8000-000000352099", senderId: OTHER, body: "Da" }], ME);
    expect(await s.send("Da")).toBe("sent");
    expect(s.texts()).toEqual(["Da"]);
  });
});
