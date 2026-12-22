import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { markRead, noteShown, readConversations, readThread, sendMessage, startConversation, type ConversationsCall } from "./contract";

type Answer = { ok: boolean; status: number; body?: unknown } | Error;
function fake(answers: Answer[], seen: unknown[] = []) {
  return (async (id: string, input: unknown) => {
    seen.push([id, input]);
    const a = answers.shift();
    if (!a) throw new Error(`unexpected ${id}`);
    if (a instanceof Error) throw a;
    return a;
  }) as unknown as ConversationsCall;
}

const ME = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0a01";
const T1 = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0a02";
const C1 = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0b01";
const C2 = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0b02";
const M1 = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0c01";
const msg = (messageId: string, conversationId = C1) => ({ messageId, conversationId, senderId: T1, body: "Pogledajte uvod.", createdAt: "2026-12-18T09:00:00.000Z" });
const conv = (conversationId: string) => ({ conversationId, kind: "direct", title: null, createdBy: T1, createdAt: "2026-12-17T09:00:00.000Z", memberIds: [ME, T1], lastMessage: msg(M1, conversationId), unreadCount: 1 });

describe("readConversations", () => {
  it("reads every page and says when there is more", async () => {
    const seen: unknown[] = [];
    const read = await readConversations(fake([
      { ok: true, status: 200, body: { conversations: [conv(C1)], nextBefore: C1 } },
      { ok: true, status: 200, body: { conversations: [conv(C2)], nextBefore: null } },
    ], seen));
    expect(read).toEqual({ kind: "ready", conversations: [conv(C1), conv(C2)], more: false });
    expect(seen.map((s) => (s as [string, { query: unknown }])[1].query)).toEqual([{}, { before: C1 }]);
  });

  it("never reads a failure, a bad answer or a doubled conversation as an empty list", async () => {
    expect(await readConversations(fake([{ ok: false, status: 401 }]))).toEqual({ kind: "signedOut" });
    expect(await readConversations(fake([{ ok: false, status: 503 }]))).toEqual({ kind: "unavailable" });
    expect(await readConversations(fake([{ ok: true, status: 200, body: { conversations: [{ conversationId: C1 }], nextBefore: null } }]))).toEqual({ kind: "unavailable" });
    expect(await readConversations(fake([
      { ok: true, status: 200, body: { conversations: [conv(C1)], nextBefore: C1 } },
      { ok: true, status: 200, body: { conversations: [conv(C1)], nextBefore: null } },
    ]))).toEqual({ kind: "unavailable" });
    expect(await readConversations(fake([new Error("mreža")]))).toEqual({ kind: "unavailable" });
  });

  it("stops after four pages and says there is more", async () => {
    const page = (id: string) => ({ ok: true, status: 200, body: { conversations: [conv(id)], nextBefore: id } });
    const ids = [C1, C2, "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0b03", "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0b04"];
    const read = await readConversations(fake(ids.map(page)));
    expect(read.kind === "ready" && [read.conversations.length, read.more]).toEqual([4, true]);
  });
});

describe("readThread", () => {
  it("reads a page of one conversation and refuses an answer for another", async () => {
    expect(await readThread(fake([{ ok: true, status: 200, body: { conversationId: C1, messages: [msg(M1)], nextBefore: null } }]), C1))
      .toEqual({ kind: "ready", messages: [msg(M1)], nextBefore: null });
    expect(await readThread(fake([{ ok: true, status: 200, body: { conversationId: C2, messages: [], nextBefore: null } }]), C1)).toEqual({ kind: "unavailable" });
    expect(await readThread(fake([{ ok: false, status: 404 }]), C1)).toEqual({ kind: "notFound" });
  });
});

describe("sendMessage and startConversation", () => {
  it("sends and carries the written message over", async () => {
    const seen: unknown[] = [];
    expect(await sendMessage(fake([{ ok: true, status: 201, body: { message: msg(M1) } }], seen), C1, "Hvala.")).toEqual({ kind: "sent", value: msg(M1) });
    expect(seen).toEqual([["messages.conversation-messages.post", { params: { conversationId: C1 }, query: undefined, body: { body: "Hvala.", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) } }]]);
  });

  it("names a refused message and a limit", async () => {
    expect(await sendMessage(fake([{ ok: false, status: 422 }]), C1, "x")).toEqual({ kind: "refused", reason: "invalid" });
    expect(await sendMessage(fake([{ ok: false, status: 429 }]), C1, "x")).toEqual({ kind: "refused", reason: "tooMany" });
    expect(await sendMessage(fake([{ ok: false, status: 401 }]), C1, "x")).toEqual({ kind: "signedOut" });
  });

  it("starts a conversation with a teacher", async () => {
    const seen: unknown[] = [];
    const started = await startConversation(fake([{ ok: true, status: 201, body: { conversation: conv(C1), message: msg(M1) } }], seen), [T1], "Dobar dan.");
    expect(started).toEqual({ kind: "sent", value: { conversation: conv(C1), message: msg(M1) } });
    expect(seen).toEqual([["messages.conversations.post", { params: undefined, query: undefined, body: { participantIds: [T1], title: null, body: "Dobar dan.", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) } }]]);
  });
});

describe("requestKey", () => {
  const written = { ok: true, status: 201, body: { message: msg(M1) } } as const;
  const started = { ok: true, status: 201, body: { conversation: conv(C1), message: msg(M1) } } as const;
  const keyOf = (seen: unknown[]) => (seen[0] as [string, { body: { requestKey: string } }])[1].body.requestKey;
  it.each([
    ["a message", written, (seen: unknown[], answer: Parameters<typeof fake>[0][number], text: string) => sendMessage(fake([answer], seen), C1, text)],
    ["a new conversation", started, (seen: unknown[], answer: Parameters<typeof fake>[0][number], text: string) => startConversation(fake([answer], seen), [T1], text)],
  ] as const)("%s repeats its key after a lost or unreadable answer; another text or a proven one takes a new key", async (_, done, send) => {
    const key = async (answer: Parameters<typeof fake>[0][number], text: string) => { const seen: unknown[] = []; await send(seen, answer, text); return keyOf(seen); };
    const first = await key(new Error("mreža"), "Prvi.");
    expect(await key({ ok: true, status: 201, body: {} }, "Prvi.")).toBe(first);
    const other = await key(new Error("mreža"), "Drugi.");
    expect(other).not.toBe(first);
    expect(await key(done, "Drugi.")).toBe(other);
    expect(await key(done, "Drugi.")).not.toBe(other);
  });

  it("a sign-in that ran out after a lost answer says the message may be there; the key stays", async () => {
    const seen: unknown[] = [];
    const call = fake([{ ok: false, status: 503 }, { ok: false, status: 401 }, written], seen);
    expect(await sendMessage(call, C1, "Treći.")).toEqual({ kind: "unavailable" });
    expect(await sendMessage(call, C1, "Treći.")).toEqual({ kind: "signedOut", unconfirmed: true });
    expect(await sendMessage(call, C1, "Treći.")).toEqual({ kind: "sent", value: msg(M1) });
    expect(new Set(seen.map((one) => keyOf([one]))).size).toBe(1);
  });

  it.each([[404, "notFound"], [422, "refused"]])("a %i after a lost answer is marked, a first one is not", async (status, kind) => {
    const text = `Nepoznat ishod ${status}.`;
    const first = await sendMessage(fake([{ ok: false, status }]), C1, text);
    expect(first.kind).toBe(kind);
    expect(first).not.toHaveProperty("unconfirmed");
    const call = fake([{ ok: false, status: 503 }, { ok: false, status }]);
    await sendMessage(call, C1, text);
    expect(await sendMessage(call, C1, text)).toMatchObject({ kind, unconfirmed: true });
    const start = fake([{ ok: false, status: 503 }, { ok: false, status }]);
    await startConversation(start, [T1], text);
    expect(await startConversation(start, [T1], text)).toMatchObject({ kind, unconfirmed: true });
  });

  it("an answer that names a message already on the page is a repeat: the text goes once more, with a new key", async () => {
    const M2 = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0c02";
    const seen: unknown[] = [];
    const call = fake([written, { ok: true, status: 201, body: { message: msg(M2) } }], seen);
    expect(await sendMessage(call, C1, "Pogledajte uvod.", new Set([M1]))).toEqual({ kind: "sent", value: msg(M2) });
    expect(seen).toHaveLength(2);
    expect(keyOf([seen[1]])).not.toBe(keyOf([seen[0]]));
  });

  it("a lost message that the thread shows is settled; another person's same text is not", async () => {
    const seen: unknown[] = [];
    const lost = () => sendMessage(fake([{ ok: false, status: 503 }], seen), C1, "Pogledajte uvod.");
    await lost();
    noteShown(C1, [msg(M1)], ME);
    await lost();
    expect(keyOf([seen[1]])).toBe(keyOf([seen[0]]));
    noteShown(C1, [msg(M1)], T1);
    await lost();
    expect(keyOf([seen[2]])).not.toBe(keyOf([seen[0]]));
  });
});

describe("markRead", () => {
  it("is true only when the server took it", async () => {
    expect(await markRead(fake([{ ok: true, status: 204 }]), C1)).toBe(true);
    expect(await markRead(fake([{ ok: false, status: 503 }]), C1)).toBe(false);
    expect(await markRead(fake([new Error("mreža")]), C1)).toBe(false);
  });
});

it("reaches the server only through the generated client, and only the conversation routes", () => {
  const dir = import.meta.dirname;
  for (const file of ["model.ts", "messages.hr.ts"]) expect(readFileSync(`${dir}/${file}`, "utf8"), file).not.toMatch(/\b(?:fetch|createApi\(|XMLHttpRequest)\b|\/api\/v\d/);
  const code = readFileSync(`${dir}/contract.ts`, "utf8");
  expect(code).not.toMatch(/\bfetch\b|\/api\/v\d/);
  expect([...code.matchAll(/call\("([^"]+)"/g)].map((m) => m[1]).sort()).toEqual([
    "messages.conversation-messages.get", "messages.conversation-messages.post", "messages.conversations.get", "messages.conversations.post", "messages.read.post",
  ]);
});
