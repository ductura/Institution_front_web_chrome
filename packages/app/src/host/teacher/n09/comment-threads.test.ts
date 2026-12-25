import { describe, expect, it } from "vitest";

import type { CommentThread } from "@/client/comments";

import { passageOf, talksOf } from "./comment-threads";
import type { Histories } from "./video";

type Anchor = NonNullable<CommentThread["anchor"]>;
const about = (nodeId: string): Anchor => ({ nodeId: nodeId as Anchor["nodeId"], quote: "prvi", prefix: "", suffix: "", startHint: 0, endHint: 4 });
const thread = (over: Partial<CommentThread>): CommentThread => ({
  id: "t", number: 1, state: "open", revision: 2, anchor: about("p1"),
  comments: [{ id: "c", role: "teacher", isOwn: false, body: "Pojasnite.", createdWindow: "2026-10-18T10:05:00.000Z", deletedWindow: null }], ...over,
});
// Revision r is segment r - 1; revision 3 changed no text of p1 and revision 4 changed it twice.
const changes = [{ index: 1, segment: 0 }, { index: 2, segment: 1 }, { index: 3, segment: 2 }, { index: 4, segment: 3 }, { index: 5, segment: 3 }];
const entry = (index: number, before: string | null, after: string | null) => ({ entry: "change", index, before, after });
const histories = new Map([
  ["p1", [entry(2, "", "prvi nacrt teksta"), entry(4, "prvi nacrt teksta", "prvi oblik teksta"), entry(5, "prvi oblik teksta", "drugi oblik teksta")]],
  ["p2", [entry(1, "", "ostaje"), entry(3, "ostaje", null)]],
]) as unknown as Histories;
const at = (over: Partial<CommentThread>, gaps: readonly { gap: "starts_later" | "resumed" }[] = []) => talksOf([thread(over)], { changes, gaps, histories } as never)[0]!;

describe("comments beside the record (R-10)", () => {
  it("stands after the last change of the commented revision and shows the paragraph then and now", () => {
    expect(at({})).toMatchObject({ at: 2, revised: 5, passage: { lead: "", removed: "prvi nacrt", inserted: "drugi oblik", tail: " teksta" } });
    expect(at({ revision: 3 })).toMatchObject({ at: 3, revised: 5 });
  });

  it("says that nothing changed, that the paragraph is gone, or that it reads the same again", () => {
    expect(at({ revision: 4 })).toMatchObject({ at: 5, revised: null, passage: null });
    expect(at({ revision: 9 })).toMatchObject({ at: 5, revised: null });
    expect(at({ revision: 1, anchor: about("p2") })).toMatchObject({ at: 1, revised: 3, passage: "gone" });
    expect(passageOf("isto", "isto")).toBeNull();
  });

  it("never guesses a place: no revision, a record that begins later, a paragraph the record does not know, the whole work", () => {
    expect(at({ revision: null })).toMatchObject({ at: null, revised: null, passage: null });
    expect(at({}, [{ gap: "starts_later" }])).toMatchObject({ at: null, revised: null });
    expect(at({ anchor: about("nepoznat") })).toMatchObject({ at: 2, revised: null });
    expect(at({ anchor: null })).toMatchObject({ at: 2, revised: null, placed: false });
  });

  it("keeps a deleted comment in its place and cuts a long paragraph around what changed", () => {
    const [comment] = thread({}).comments;
    expect(at({ comments: [{ ...comment!, body: null }] }).said).toEqual([{ id: "c", role: "teacher", text: null }]);
    const long = "riječ ".repeat(40);
    const passage = passageOf(`${long}staro ${long}`, `${long}novo ${long}`)!;
    expect(passage).toMatchObject({ removed: "staro", inserted: "novo" });
    expect(passage.lead).toMatch(/^…riječ/);
    expect(passage.tail).toMatch(/riječ…$/);
    expect(passage.lead.length + passage.tail.length).toBeLessThan(130);
  });
  it("shows both ends of a long addition and leaves its middle on the paper", () => {
    const { inserted } = passageOf("Uvod.", `Uvod. početak ${"riječ ".repeat(200)}kraj`)!;
    expect(inserted).toMatch(/^\s?početak .* … .*kraj$/);
    expect(inserted.length).toBeLessThan(300);
  });

  it("shows an addition and a deletion alone", () => {
    expect(passageOf("jedan tri", "jedan dva tri")).toMatchObject({ removed: "", inserted: "dva " });
    expect(passageOf("jedan dva tri", "jedan tri")).toMatchObject({ inserted: "" });
  });
});
