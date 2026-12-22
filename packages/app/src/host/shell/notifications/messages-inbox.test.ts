// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import vectors from "../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };

import { contractInbox, inboxRoute, readInbox, readMessageInbox, readUnreadIds, type InboxAnswer, type InboxTransport } from "./inbox";
import { applyReads, entriesOf, INITIAL, kindOf, serverKindOf, UNMUTABLE_KINDS, unreadOf } from "./notifications-state";
import { notificationKindText } from "./text";

// PORUKE-WEB: the bell shows new messages (notifications.conversation-messages.list.get) beside the other inboxes.
// The page holds identifiers only (no text), and a line leads to its conversation. Invented identifiers only.
const ID = "00000000-0000-4000-8000-000000002701";
const ID2 = "00000000-0000-4000-8000-000000002702";
const CONVERSATION = "00000000-0000-4000-8000-0000000027c1";
const MESSAGE = "00000000-0000-4000-8000-0000000027e1";
const line = (over: Record<string, unknown> = {}) => ({
  id: ID, kind: "conversation_message", targetId: CONVERSATION, conversationId: CONVERSATION, messageId: MESSAGE,
  createdAt: "2026-12-14T09:00:00.000Z", readAt: null, archivedAt: null, snoozedUntil: null, ...over,
});
const transport = (page: InboxAnswer, main: InboxAnswer = { ok: true, body: { notifications: [], nextBefore: null } }): InboxTransport => ({
  list: async () => main, listMessages: async () => page, markRead: async () => ({ ok: true, body: undefined }),
});
const EMPTY = { kind: "available", items: [], nextBefore: null } as const;

describe("new messages in the bell", () => {
  it("reads the contract's inbox vector and keeps the conversation of each line", async () => {
    const inbox = (vectors as { route: string; name: string; response: { body: unknown } }[]).find((v) => v.route === "notifications.conversation-messages.list.get" && v.name === "inbox")!;
    const read = await readMessageInbox(transport({ ok: true, body: inbox.response.body }));
    expect(read.kind).toBe("available");
    if (read.kind !== "available") return;
    const sent = (inbox.response.body as { notifications: { conversationId: string }[] }).notifications;
    expect(read.items.map((i) => [i.kind, i.conversationId])).toEqual(sent.map((n) => ["conversation_message", n.conversationId.toLowerCase()]));
  });
  it("skips a line without its conversation (it would lead nowhere) and keeps the rest", async () => {
    const read = await readMessageInbox(transport({ ok: true, body: { notifications: [line({ conversationId: "x" }), line({ id: ID2 })], nextBefore: null } }));
    expect(read.kind === "available" && read.items.map((i) => i.id)).toEqual([ID2]);
  });
  it("a refused page is unavailable, never an empty inbox; a transport without the route reads as empty", async () => {
    expect(await readMessageInbox(transport({ ok: false, status: 503 }))).toEqual({ kind: "unavailable" });
    expect(await readMessageInbox(transport({ ok: false, status: 401 }))).toEqual({ kind: "signedOut" });
    expect(await readMessageInbox({ list: async () => ({ ok: false, status: 404 }), markRead: async () => ({ ok: false, status: 404 }) })).toEqual(EMPTY);
  });
  it("a line leads to its conversation", () => {
    expect(inboxRoute({ kind: "conversation_message", targetId: CONVERSATION, conversationId: CONVERSATION })).toBe(`/poruke/${CONVERSATION}`);
  });
  it("for a teacher a message leads to its conversation and a handover to the teacher's courses, in one list", async () => {
    const handover = { id: ID2, kind: "course_handover", targetId: MESSAGE, createdAt: "2026-12-14T08:00:00.000Z", readAt: null, archivedAt: null, snoozedUntil: null };
    const both = transport({ ok: true, body: { notifications: [line()], nextBefore: null } }, { ok: true, body: { notifications: [handover], nextBefore: null } });
    const state = applyReads(INITIAL, await readInbox(both), EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, await readMessageInbox(both));
    const routes = (staff: boolean) => entriesOf(state, (item) => inboxRoute(item, staff)).map((entry) => entry.href);
    expect(routes(true)).toEqual([`/poruke/${CONVERSATION}`, "/nastavnik/moji-kolegiji"]);
    expect(routes(false)).toEqual([`/poruke/${CONVERSATION}`, "/student/moji-kolegiji"]);
  });
  it("counts with the other inboxes and has a text, an icon of its own and no mute of the whole kind", async () => {
    const messages = await readMessageInbox(transport({ ok: true, body: { notifications: [line()], nextBefore: null } }));
    const state = applyReads(INITIAL, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, messages);
    expect(unreadOf(state)).toBe(1);
    const [entry] = entriesOf(state, (item) => inboxRoute(item));
    expect(entry).toMatchObject({ text: notificationKindText.conversation_message, kind: "message", href: `/poruke/${CONVERSATION}` });
    expect(kindOf.conversation_message).toBe("message");
    expect(UNMUTABLE_KINDS).toContain("message");
    expect(Object.keys(serverKindOf)).not.toContain("message");
  });
  it("a failed messages read keeps the lines already known", async () => {
    const first = applyReads(INITIAL, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, await readMessageInbox(transport({ ok: true, body: { notifications: [line()], nextBefore: null } })));
    const after = applyReads(first, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, { kind: "unavailable" });
    expect(after.items.map((i) => i.id)).toEqual([ID]);
  });
  it("'mark all' collects the unread message lines too", async () => {
    expect(await readUnreadIds(transport({ ok: true, body: { notifications: [line(), line({ id: ID2, readAt: "2026-12-14T09:01:00.000Z" })], nextBefore: null } }))).toContain(ID);
  });
  it("the contract transport reads the route of the generated client", async () => {
    const seen: string[] = [];
    const inbox = contractInbox((async (input: RequestInfo | URL) => {
      seen.push(new URL(String(input), "https://app.test").pathname);
      return new Response(JSON.stringify({ notifications: [line()], nextBefore: null }), { status: 200, headers: { "content-type": "application/json" } });
    }) as typeof fetch);
    const answer = await inbox.listMessages?.();
    expect(seen).toEqual(["/api/v1/notifications/conversation-messages"]);
    expect(answer?.ok).toBe(true);
  });
});
