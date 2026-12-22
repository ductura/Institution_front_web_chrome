import { describe, expect, it } from "vitest";

import type { Conversation, Message } from "@/client/messages";

import { awayNow, chronological, conversationName, courseGroupsOf, matches, MAX_JOIN_PAGES, mergeConversations, nameOf, pickablePeople, readToHead, selfIdOf, stampOf, type Directory } from "./model";

// Invented ids and names only.
const ME = "00000000-0000-4000-8000-0000000000a1";
const ANA = "00000000-0000-4000-8000-0000000000a2";
const BORNA = "00000000-0000-4000-8000-0000000000a3";
const CVITA = "00000000-0000-4000-8000-0000000000a4";

const conversation = (id: string, memberIds: string[], extra: Partial<Conversation> = {}): Conversation => ({
  conversationId: `00000000-0000-4000-8000-0000000000c${id}`, kind: memberIds.length > 2 ? "group" : "direct", title: null, createdBy: memberIds[0] ?? ME,
  createdAt: "2026-12-14T09:00:00.000Z", memberIds, lastMessage: null, unreadCount: 0, ...extra,
});
const message = (id: string, at: string, senderId = ANA): Message => ({ messageId: `00000000-0000-4000-8000-0000000000e${id}`, conversationId: conversation("1", []).conversationId, senderId, body: "Dobar dan.", createdAt: at });
const directory: Directory = new Map([[ANA, { id: ANA, name: "Ana Anić", detail: "Student · Ogledni kolegij" }], [BORNA, { id: BORNA, name: "Borna Borić", detail: null }]]);

describe("selfIdOf", () => {
  it("takes the id the server gave back for the caller first", () => {
    expect(selfIdOf([conversation("1", [ME, ANA])], ME)).toBe(ME);
  });
  it("learns the one id every conversation shares", () => {
    expect(selfIdOf([conversation("1", [ME, ANA]), conversation("2", [BORNA, ME.toUpperCase()])], null)).toBe(ME);
  });
  it("guesses nothing from one conversation or when two ids are shared", () => {
    expect(selfIdOf([conversation("1", [ME, ANA])], null)).toBeNull();
    expect(selfIdOf([conversation("1", [ME, ANA]), conversation("2", [ME, ANA, BORNA])], null)).toBeNull();
  });
});

describe("names", () => {
  it("say Vi for the caller, the known name, else Sudionik with the end of the id", () => {
    expect(nameOf(ME, directory, ME)).toBe("Vi");
    expect(nameOf(ANA.toUpperCase(), directory, ME)).toBe("Ana Anić");
    expect(nameOf(CVITA, directory, ME)).toBe("Sudionik 00a4");
  });
  it("a conversation is its title, else the other members", () => {
    expect(conversationName(conversation("1", [ME, ANA], { title: "Grupa A" }), directory, ME)).toBe("Grupa A");
    expect(conversationName(conversation("1", [ME, ANA]), directory, ME)).toBe("Ana Anić");
    const many = [ME, ANA, BORNA, CVITA, "00000000-0000-4000-8000-0000000000a5"];
    expect(conversationName(conversation("1", many), directory, ME)).toBe("Ana Anić, Borna Borić, Sudionik 00a4 i još 1");
  });
});

describe("pages", () => {
  it("conversations: one line each, the newer answer wins, latest activity first", () => {
    const old = conversation("1", [ME, ANA], { unreadCount: 2 });
    const newer = conversation("2", [ME, BORNA], { lastMessage: message("1", "2026-12-15T10:00:00.000Z") });
    const merged = mergeConversations([old], [newer, { ...old, unreadCount: 0 }]);
    expect(merged.map((c) => c.conversationId)).toEqual([newer.conversationId, old.conversationId]);
    expect(merged[1]?.unreadCount).toBe(0);
  });
  it("messages: oldest first, each once", () => {
    const a = message("1", "2026-12-14T09:00:00.000Z");
    const b = message("2", "2026-12-14T09:05:00.000Z");
    expect(chronological([b], [b, a]).map((m) => m.messageId)).toEqual([a.messageId, b.messageId]);
  });
});

describe("courseGroupsOf", () => {
  it("one group per named group of a course and the whole course; an empty course has none", () => {
    const groups = courseGroupsOf([
      { id: "k1", name: "Ogledni kolegij", students: [{ studentId: ANA, groupName: "Grupa B" }, { studentId: BORNA, groupName: "Grupa A" }, { studentId: CVITA, groupName: null }] },
      { id: "k2", name: "Prazan kolegij", students: [] },
    ]);
    expect(groups.map((g) => [g.label, g.memberIds])).toEqual([
      ["Ogledni kolegij · Grupa A", [BORNA]],
      ["Ogledni kolegij · Grupa B", [ANA]],
      ["Ogledni kolegij · Svi studenti kolegija", [ANA, BORNA, CVITA]],
    ]);
  });
});

describe("pickablePeople", () => {
  it("joins the directory and the members of the conversations, never the caller", () => {
    const people = pickablePeople(directory, [conversation("1", [ME, CVITA])], ME);
    expect(people.map((p) => p.name)).toEqual(["Ana Anić", "Borna Borić", "Sudionik 00a4"]);
  });
  it("search ignores case and diacritics", () => {
    expect(matches({ id: ANA, name: "Šime Đurić", detail: null }, "sime duric")).toBe(true);
    expect(matches({ id: ANA, name: "Ana Anić", detail: "Ogledni kolegij" }, "ogledni")).toBe(true);
    expect(matches({ id: ANA, name: "Ana Anić", detail: null }, "borna")).toBe(false);
  });
});

describe("stampOf", () => {
  it("writes Zagreb time and nothing for an unreadable instant", () => {
    expect(stampOf("2026-12-14T09:05:00.000Z")).toBe("14. 12. 2026. u 10:05");
    expect(stampOf("nije-vrijeme")).toBe("");
  });
});

describe("readToHead", () => {
  type Item = { id: string; at: string };
  const item = (n: number): Item => ({ id: `i${n}`, at: `t${String(n).padStart(4, "0")}` });
  // Items n, n-1, ... 1, two a page.
  const from = (n: number) => ({ items: [item(n), item(n - 1)], nextBefore: n > 2 ? `i${n - 1}` : null });
  const next = async (before: string) => from(Number(before.slice(1)) - 1);
  const read = (top: number, known: Item | null) => readToHead(from(top), known, (i) => i, next);

  it("reads on until the known head, and no further", async () => {
    const run = await read(8, item(5));
    expect(run.items.map((i) => i.id)).toEqual(["i8", "i7", "i6", "i5"]);
    expect(run).toMatchObject({ joined: true, nextBefore: "i5" });
  });
  it("a head that has moved to the top (same id, later time) does not count as reached", async () => {
    const run = await readToHead(from(8), { id: "i8", at: item(5).at }, (i) => i, next);
    expect(run.joined).toBe(true);
    expect(run.items.map((i) => i.id)).toEqual(["i8", "i7", "i6", "i5", "i4", "i3"]);
  });
  it("nothing known, or a head further than the most pages, stands alone with its own cursor", async () => {
    expect(await read(8, null)).toMatchObject({ joined: false, nextBefore: "i7" });
    const far = await read(100, item(1));
    expect(far.joined).toBe(false);
    expect(far.items).toHaveLength(2 * MAX_JOIN_PAGES);
    expect(far.nextBefore).toBe(far.items.at(-1)?.id);
  });
});

describe("awayNow", () => {
  const notice = (userId: string, endsAt: string) => ({ messageId: message("1", endsAt).messageId, userId, note: "Odsutnost.", endsAt, createdAt: "2026-12-14T09:00:00.000Z" });
  it("keeps the latest end of each member, without the caller and without what has ended", () => {
    const notices = [notice(ANA, "2026-12-20T09:00:00.000Z"), notice(ANA, "2026-12-22T09:00:00.000Z"), notice(ANA, "2026-12-21T09:00:00.000Z"), notice(ME, "2026-12-22T09:00:00.000Z"), notice(BORNA, "2026-12-15T09:00:00.000Z")];
    expect(awayNow(notices, Date.parse("2026-12-16T09:00:00.000Z"), ME).map((n) => [n.userId, n.endsAt])).toEqual([[ANA, "2026-12-22T09:00:00.000Z"]]);
  });
});
