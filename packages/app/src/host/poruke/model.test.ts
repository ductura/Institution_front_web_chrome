import { describe, expect, it } from "vitest";

import type { Conversation, Message } from "@/client/messages";

import { chronological, conversationName, courseGroupsOf, matches, mergeConversations, nameOf, pickablePeople, selfIdOf, stampOf, type Directory } from "./model";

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
