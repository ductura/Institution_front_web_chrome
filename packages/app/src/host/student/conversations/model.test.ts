import { describe, expect, it } from "vitest";

import type { MyCourse } from "../read/assignments";
import type { Conversation, Message } from "./contract";
import { conversationsHr as t } from "./messages.hr";
import { byActivity, contactsOf, conversationLabel, directWith, draftProblem, MAX_BODY, selfIdOf, senderLabel, unreadTotal, withMessage } from "./model";

const ME = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0a01";
const T1 = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0a02";
const T2 = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0a03";
const X = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0a04";

const courses = [
  { id: "k1", name: "Probni kolegij", assignments: [], teachers: [{ id: T2, givenName: "Ana", familyName: "Horvat", role: "holder" }, { id: T1.toUpperCase(), givenName: "Iva", familyName: "Babić", role: "collaborator" }] },
  { id: "k2", name: "Drugi kolegij", assignments: [], teachers: [{ id: T1, givenName: "Iva", familyName: "Babić", role: "holder" }] },
  { id: "k3", name: "Treći kolegij", assignments: [] },
] as unknown as MyCourse[];
const contacts = contactsOf(courses);

const msg = (messageId: string, senderId: string, createdAt = "2026-12-18T09:00:00.000Z"): Message => ({ messageId, conversationId: "c", senderId, body: "Tekst", createdAt });
const conv = (id: string, extra: Partial<Conversation> = {}): Conversation => ({
  conversationId: id, kind: "direct", title: null, createdBy: T1, createdAt: "2026-12-10T09:00:00.000Z", memberIds: [ME, T1], lastMessage: null, unreadCount: 0, ...extra,
});

describe("contacts", () => {
  it("lists each teacher once with their courses, by surname", () => {
    expect(contacts).toEqual([
      { id: T1, name: "Iva Babić", courses: ["Probni kolegij", "Drugi kolegij"] },
      { id: T2, name: "Ana Horvat", courses: ["Probni kolegij"] },
    ]);
  });
});

describe("names", () => {
  it("tells the student's own id only in a conversation of two with one known teacher", () => {
    expect(selfIdOf(conv("a"), contacts)).toBe(ME);
    expect(selfIdOf(conv("a", { kind: "group", memberIds: [ME, T1, T2] }), contacts)).toBeNull();
    expect(selfIdOf(conv("a", { memberIds: [T1, T2] }), contacts)).toBeNull();
    expect(selfIdOf(conv("a", { memberIds: [ME, X] }), contacts)).toBeNull();
  });

  it("labels a conversation by its title or the others in it, and a sender by name", () => {
    expect(conversationLabel(conv("a"), contacts, ME)).toBe("Iva Babić");
    expect(conversationLabel(conv("a", { title: "Seminar" }), contacts, ME)).toBe("Seminar");
    expect(conversationLabel(conv("a", { kind: "group", memberIds: [ME, T1, X] }), contacts, ME)).toBe("Iva Babić, Sudionik");
    expect(conversationLabel(conv("a", { kind: "group", memberIds: [ME, T2, X, "y", "z"] }), contacts, null)).toBe(`Ana Horvat, ${t.others(4)}`);
    expect(senderLabel(msg("m", ME), contacts, ME)).toBe("Vi");
    expect(senderLabel(msg("m", T1.toUpperCase()), contacts, ME)).toBe("Iva Babić");
    expect(senderLabel(msg("m", X), contacts, ME)).toBe("Sudionik");
    expect(senderLabel(msg("m", ME), contacts, null)).toBe("Sudionik");
  });
});

describe("list", () => {
  it("orders by the last activity, counts the unread and finds the conversation with a teacher", () => {
    const a = conv("a", { lastMessage: msg("m1", T1, "2026-12-18T09:00:00.000Z"), unreadCount: 2 });
    const b = conv("b", { createdAt: "2026-12-19T09:00:00.000Z", memberIds: [ME, T2], unreadCount: 1 });
    const g = conv("g", { kind: "group", memberIds: [ME, T1, T2] });
    expect(byActivity([g, a, b]).map((c) => c.conversationId)).toEqual(["b", "a", "g"]);
    expect(unreadTotal([a, b, g])).toBe(3);
    expect(t.unread(3)).toBe("3 nepročitane");
    expect(directWith([g, a, b], T1.toUpperCase())?.conversationId).toBe("a");
    expect(directWith([g], T1)).toBeNull();
  });
});

describe("draft", () => {
  it("stops an empty, too long or unreadable message", () => {
    expect(draftProblem("  \n ")).toBe("empty");
    expect(draftProblem("a".repeat(MAX_BODY))).toBeNull();
    expect(draftProblem("a".repeat(MAX_BODY + 1))).toBe("tooLong");
    expect(draftProblem("a\u0000b")).toBe("unreadable");
    expect(draftProblem("a\uD800b")).toBe("unreadable");
    expect(draftProblem("Hvala 😊")).toBeNull();
  });

  it("puts a sent message first, once", () => {
    const old = [msg("m1", T1)];
    expect(withMessage(old, msg("m2", ME)).map((m) => m.messageId)).toEqual(["m2", "m1"]);
    expect(withMessage([msg("m2", ME), ...old], msg("m2", ME)).map((m) => m.messageId)).toEqual(["m2", "m1"]);
  });
});
