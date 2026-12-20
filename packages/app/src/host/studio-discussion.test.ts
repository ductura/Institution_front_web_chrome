import { describe, expect, it } from "vitest";
import type { CommentThread, ThreadComment } from "@/client/comments";
import { discussionReply, discussionTopic, topicKind, topicPrefixes } from "./studio-discussion";

function entry(role: "student" | "teacher", body: string | null, isOwn = role === "teacher"): ThreadComment {
  return { body, role, isOwn, id: "private", createdWindow: "private", deletedWindow: body ? null : "deleted" };
}

function thread(...comments: ThreadComment[]): CommentThread {
  return {
    id: "private", number: 7, revision: 3, state: "open", comments,
    anchor: { nodeId: "p1" as NonNullable<CommentThread["anchor"]>["nodeId"], quote: "Tvrdnja", prefix: "private", suffix: "private", startHint: 0, endHint: 7 },
  };
}

const prompt = topicPrefixes.understanding + "Pitanje o postupku.";
const first = entry("teacher", prompt);

describe("comments deliberately shared in Studio", () => {
  it.each(Object.entries(topicPrefixes))("recognises the %s topic only on a complete first line", (kind, prefix) => {
    expect(topicKind(prefix + "Pitanje")).toBe(kind);
    expect(topicKind("Citat: " + prefix + "Pitanje")).toBeNull();
    expect(topicKind(prefix + "  ")).toBeNull();
  });

  it("omits unanchored, unrelated, deleted and other authors' conversations", () => {
    expect(discussionTopic(thread(entry("teacher", "Redovni komentar.")))).toBeNull();
    expect(discussionTopic(thread(entry("student", prompt)))).toBeNull();
    expect(discussionTopic(thread(entry("teacher", prompt, false)))).toBeNull();
    expect(discussionTopic(thread(entry("teacher", null)))).toBeNull();
    expect(discussionTopic({ ...thread(first), anchor: null })).toBeNull();
  });

  it("marks a deleted student reply instead of an empty bubble", () => {
    const topic = discussionTopic(thread(first, entry("student", null), entry("teacher", null, false), entry("student", "Ostaje.")))!;
    expect(topic.replies).toEqual([
      { role: "student", body: "Komentar je obrisan.", deleted: true },
      { role: "student", body: "Ostaje.", deleted: false },
    ]);
    // A deleted answer does not unlock the teacher's follow-up.
    expect(discussionReply(discussionTopic(thread(first, entry("student", null)))!, "Hvala")).toBeNull();
  });

  it("uses server roles and drops metadata even if a student copies the teacher's text", () => {
    const topic = discussionTopic(thread(first, entry("student", null), entry("teacher", "private", false),
      entry("student", "Moje tumačenje\nOdgovor."), entry("teacher", "Hvala.")))!;
    expect(topic).toEqual({ number: 7, count: 5, revision: 3, kind: "understanding", closed: false,
      block: "p1", quote: "Tvrdnja", start: 0, body: prompt,
      replies: [{ role: "student", body: "Komentar je obrisan.", deleted: true },
        { role: "student", body: "Moje tumačenje\nOdgovor.", deleted: false }, { role: "teacher", body: "Hvala.", deleted: false }] });
    expect(discussionReply(topic, "  Hvala! ")).toBe("Hvala!");
    expect(discussionReply({ ...topic, closed: true }, "Hvala!")).toBeNull();
    expect(discussionReply(discussionTopic(thread(first, entry("student", null)))!, "Moje tumačenje")).toBeNull();
  });
});
