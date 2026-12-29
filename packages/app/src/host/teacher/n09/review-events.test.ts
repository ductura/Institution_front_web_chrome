import { expect, it } from "vitest";
import type { CommentThread } from "@/client/comments";
import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { captionOf, captionReview, sentences } from "./captioned";
import { schedule } from "./quick-timing";
import { placeEvents } from "./review-events";

const step = (index: number, segment = 0): ReplayPlayerChange =>
  ({ index, source: "editor", kind: "insert", blockIds: ["a"], segment });
const changes = Array.from({ length: 400 }, (_, i) => step(i + 1, Math.floor(i / 100)));
const record = { total: 400, entries: changes.map(change => ({ entry: "change" as const, change })) };
const thread = (revision: number | null, role: "teacher" | "student") => ({ revision, comments: [{ role }] }) as unknown as CommentThread;
const cite = (index: number, beforeCount: number, afterCount: number) => ({ index, source: "izvor", citation: { beforeCount, afterCount } });

it("places comments and the declaration at the last change of their revision and nowhere else", () => {
  expect(placeEvents({ threads: [thread(1, "teacher"), thread(null, "student"), thread(9, "student")], revision: 3 }, record, null, i => i))
    .toEqual({ comments: [{ index: 100, role: "teacher" }], declarations: [300] });
});

it("places every comment, reply and attempt's declaration where the server says, and nowhere else", () => {
  const row = (id: string, ...roles: ("teacher" | "student")[]) =>
    ({ id, revision: 1, comments: roles.map((role, i) => ({ id: id + i, role })) }) as unknown as CommentThread;
  const at = (threadId: string, position: number, revision: number) => ({ threadId, commentId: threadId + position, revision });
  const moments = {
    // Before the first saved revision, past the record, and one the list of comments does not have.
    comments: [at("a", 0, 1), at("a", 1, 2), at("b", 0, 0), at("b", 1, 9), at("c", 0, 3)],
    declarations: [{ attempt: 1, revision: 2 }, { attempt: 2, revision: 4 }],
  };
  const read = { threads: [row("a", "teacher", "student"), row("b", "teacher", "student")], revision: 4, moments };
  const placed = placeEvents(read, record, null, i => i);
  expect(placed).toEqual({ comments: [{ index: 100, role: "teacher" }, { index: 200, role: "student", reply: true }], declarations: [200, 400] });
  const review = captionReview(changes, [], new Map(), [], false, placed);
  expect(sentences(review.moments.get(200)!)).toBe(
    "Uz ovu verziju rada student je odgovorio na komentar. Uz ovu verziju rada potvrđena je izjava o uporabi umjetne inteligencije.");
  expect(review.priority).toEqual(expect.arrayContaining([100, 200, 400]));
  const both = captionReview(changes, [], new Map(), [], false,
    { comments: [{ index: 7, role: "teacher" }, { index: 7, role: "student", reply: true }] });
  expect(sentences(both.moments.get(7)!)).toBe("Uz ovu verziju rada dodani su komentari.");
  // A record that could not be read to its end places nothing on its last change.
  expect([...captionReview(changes, [], new Map(), [], true, placed).moments.keys()]).toEqual([100, 200]);
});

it("titles each recorded moment in one sentence and plays what was written after a submission", () => {
  const placed = { comments: [{ index: 100, role: "teacher" as const }], declarations: [300] };
  // A split moves a citation between two rows of one change: nothing was added.
  const sources = [cite(40, 0, 1), cite(60, 1, 0), cite(60, 0, 1)];
  const review = captionReview(changes, sources, new Map([[300, 1]]), [{ beforeIndex: 350 }], false, placed);
  // The page makes each gap a required stop.
  const gap = new Set([350]);
  expect([...review.moments.keys()].sort((a, b) => a - b)).toEqual([40, 100, 300]);
  expect(sentences(review.moments.get(40)!)).toBe("U ovoj promjeni dodan je navod.");
  expect(sentences(review.moments.get(100)!)).toBe("Uz ovu verziju rada nastavnik je otvorio komentar.");
  expect(captionOf(review, changes[299]!, "type", 1, false)).toBe("Sesija 1. Upisano u Ducturi. Uz ovu verziju rada potvrđena je izjava o uporabi umjetne inteligencije. Ova je verzija rada predana.");
  for (const seconds of [30, 120, 600]) {
    const plan = () => schedule(400, seconds, [], [], gap, review);
    const frames = plan();
    expect(plan()).toEqual(frames);
    expect(frames.map(f => f.index)).toEqual(expect.arrayContaining([40, 100, 300, 350, 400]));
    expect(sentences(review.moments.get(300)!)).toContain("Ova je verzija rada predana.");
    expect(frames.reduce((sum, f) => sum + f.ms, 0)).toBeCloseTo(Math.min(seconds, 400 * 1.2) * 1000, 3);
    expect(frames.find(f => f.index === 40)!.ms).toBeCloseTo(3000, 3);
  }
  const captioned = schedule(400, review, [], [], gap, review);
  expect(captioned.map(f => f.index)).toEqual(expect.arrayContaining([300, 350, 400]));
  expect(captioned.find(f => f.index === 350)).toMatchObject({ pause: true });
  expect(captioned.reduce((sum, f) => sum + f.ms, 0)).toBeLessThanOrEqual(180_000);
  // Every submission stays, even more of them than a short length forces in.
  const many = captionReview(changes, [], new Map([10, 20, 30, 40, 50, 60, 70, 80].map((at, i) => [at, i + 1])), [], false);
  expect(schedule(400, 30, [], [], new Set(), many).map(f => f.index)).toEqual(expect.arrayContaining([...many.submissions, 400]));
});

it("titles an explicit zero only at the opening without inventing a change, author or timestamp", () => {
  const comment = { id: "c", role: "student", body: "privatno" as string | null, deletedWindow: null };
  const threads = [{ id: "t", revision: null, comments: [comment] }] as unknown as CommentThread[];
  const moments = { comments: [{ threadId: "t", commentId: "c", revision: 0 }], declarations: [] };
  const setup = (list: CommentThread[], data: typeof moments | null) => {
    const placed = placeEvents({ threads: list, moments: data, revision: null }, record, null, i => i);
    return captionReview(changes, [], new Map(), [], false, placed);
  };
  const review = setup(threads, moments);
  expect(review.priority).not.toContain(0);
  expect(review.moments.size).toBe(0);
  expect(captionOf(review, changes[0]!, "type", 1, false)).toBe(
    "Zapis smješta komentar prije prve verzije rada na poslužitelju. Sesija 1. Upisano u Ducturi.");
  expect(captionOf(review, changes[1]!, "type", 1, false)).not.toContain("komentar");
  for (const invalid of [setup(threads, null), setup([], moments), setup(threads, { comments: [], declarations: [] })]) {
    expect(captionOf(invalid, changes[0]!, "type", 1, false)).not.toContain("komentar");
  }
  comment.body = null;
  expect(setup(threads, moments).beforeFirst).toBeFalsy();
});
