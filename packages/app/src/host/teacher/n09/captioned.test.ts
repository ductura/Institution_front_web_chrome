import { expect, it } from "vitest";
import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { captionOf, captionReview } from "./captioned";
import { quickReviewMessages } from "./quick-review/messages.hr";
import { CAPTION_FRAME_SECONDS, schedule } from "./quick-timing";

const step = (index: number): ReplayPlayerChange =>
  ({ index, source: "editor", kind: "insert", blockIds: ["a"], segment: 0 });

it("fits the real highlights and mandatory pauses into a dense selection at normal speed", () => {
  const changes = Array.from({ length: 1000 }, (_, i) => step(i + 1));
  changes[201]!.restore = { revision: 3, restoredFromRevision: 1 };
  changes[297]!.suggestion = { beforeRevision: 4, authorRole: "teacher" };
  const review = captionReview(changes, [{ index: 121, citation: {} }, { index: 71 }],
    new Map([[805, 2]]), [{ beforeIndex: 152 }], false);
  const frames = schedule(1000, review, changes.map(({ index }) => ({ index, weight: 5 })), [500, 1000], new Set([152, 306]));
  expect(frames).toHaveLength(45);
  expect(frames.every(({ ms, index }, i) => ms === 4000 && index > (frames[i - 1]?.index ?? 0))).toBe(true);
  expect(frames.map(f => f.index)).toEqual(expect.arrayContaining([1, 71, 121, 152, 202, 298, 306, 500, 805, 1000]));
  expect(frames.find(f => f.index === 152)).toMatchObject({ pause: true });
  const title = (n: number) => captionOf(review, changes[n - 1]!, "type", 2, false);
  expect(title(121)).toBe("Sesija 2. Promjena broja navoda u dijelu rada.");
  expect(title(71)).toContain("Promjena popisa izvora");
  expect(title(202)).toContain("Vraćena verzija 1 kao verzija 3");
  expect(title(298)).toContain("Prihvaćen prijedlog nastavnika");
  expect(title(805)).toContain("Ova je verzija rada predana.");
  expect(title(806)).not.toContain("predana");
});

it("never guesses a submission at a broken end or a session without a span", () => {
  const review = captionReview([step(1)], [], new Map([[1, 3]]), [], true);
  expect(captionOf(review, step(1), "type", undefined, true)).toBe("Praznina u zapisu. Upisano u Ducturi.");
  expect(schedule(1, review, [], [], new Set())).toMatchObject([{ index: 1, ms: 4000 }]);
});

it("shows browser reports at their exact changes, without treating them as pauses or chain gaps", () => {
  for (const count of [2, 200]) {
    const changes = Array.from({ length: 240 }, (_, i) => step(i + 1));
    for (const index of count === 2 ? [21, 201] : Array.from({ length: count }, (_, i) => i + 21)) {
      changes[index - 1]!.stepsNotReceived = true;
    }
    const review = captionReview(changes, [], new Map(), [], false);
    const frames = schedule(240, review, [], [], new Set());
    expect(frames).toHaveLength(45);
    expect(frames.every(frame => "pause" in frame && frame.pause === false && frame.ms === 4000)).toBe(true);
    const marked = frames.filter(f => changes[f.index - 1]!.stepsNotReceived);
    if (count === 2) expect(marked.map(f => f.index)).toEqual([21, 201]);
    else {
      expect(marked[0]!.index).toBeLessThan(60);
      expect(marked.at(-1)!.index).toBeGreaterThan(180);
    }
    for (const change of changes) {
      const caption = captionOf(review, change, "type", 1, false);
      if (change.stepsNotReceived) {
        expect(caption).toContain(`Dio koraka pisanja prije promjene ${change.index} nije zaprimljen. Tako je javio preglednik pri slanju. Uzrok nepoznat.`);
        expect(caption).not.toMatch(/Praznina|stanka|mirovanje/);
      } else expect(caption).not.toContain("zaprimljen");
    }
  }
});

it.each([[0, 45, "3 min"], [46, 46, "3 min 4 s"], [90, 90, "6 min"]] as const)(
  "estimates all selected frames including the last with %i required submissions", (size, count, duration) => {
    const changes = Array.from({ length: 240 }, (_, i) => step(i + 1));
    const sent = new Map(Array.from({ length: size }, (_, i) => [i === size - 1 ? changes.length : i + 1, i + 1] as const));
    const review = captionReview(changes, [], sent, [], false);
    const frames = schedule(changes.length, review, [], [], new Set());
    expect(frames).toHaveLength(count);
    expect(frames.map(f => f.index)).toEqual(expect.arrayContaining([...sent.keys()]));
    const seconds = frames.length * CAPTION_FRAME_SECONDS;
    expect(seconds).toBe(frames.reduce((sum, f) => sum + f.ms, 0) / 1000);
    expect(quickReviewMessages.estimate(seconds)).toBe(`Oko ${duration} pri 1×, bez stanki.`);
  },
);
