// P0 (okvir): how the shell hands the chapters and the student's threads to the margin. Invented data only.
import { describe, expect, it } from "vitest";

import { chaptersOf } from "./model";
import { marginBlocks, marginComments } from "./PredanoOkvir";

const CHAPTERS = chaptersOf(
  [
    { id: "h1", heading: true, text: "Prvo poglavlje" }, { id: "p1", heading: false, text: "Prvi odlomak." }, { id: "p2", heading: false, text: "Drugi odlomak." },
    { id: "h2", heading: true, text: "Drugo poglavlje" }, { id: "p3", heading: false, text: "Treći odlomak." },
  ],
  [{ id: "h1", level: 1, text: "Prvo poglavlje" }, { id: "h2", level: 1, text: "Drugo poglavlje" }], "Uvod");

describe("margin wiring", () => {
  it("numbers the paragraphs inside each chapter and carries the chapter index", () => {
    expect(marginBlocks(CHAPTERS).map((b) => [b.id, b.chapter, b.position, b.section])).toEqual([
      ["p1", "Prvo poglavlje", 1, 0], ["p2", "Prvo poglavlje", 2, 0], ["p3", "Drugo poglavlje", 1, 1],
    ]);
  });

  it("maps a thread to a comment: resolved from the state, deleted replies dropped, unplaced threads left out", () => {
    const anchor = { nodeId: "p1", quote: "Prvi", prefix: "", suffix: "", startHint: 0, endHint: 4 };
    const comment = (id: string, role: "teacher" | "student", body: string | null) => ({ id, role, isOwn: false, body, createdWindow: "", deletedWindow: null });
    const out = marginComments({
      kind: "ok",
      threads: [
        { id: "t1", number: 1, state: "resolved", anchor, revision: 1, comments: [comment("c1", "student", "Pitanje"), comment("c2", "teacher", "Odgovor"), comment("c3", "student", null)] },
        { id: "t2", number: 2, state: "open", anchor: null, revision: 1, comments: [comment("c4", "student", "Bez mjesta")] },
      ],
    } as never, 3);
    expect(out).toEqual([{ id: "t1", block: "p1", version: 3, start: 0, end: 4, quote: "Prvi", resolved: true, body: "Pitanje", replies: [{ role: "teacher", text: "Odgovor" }] }]);
    expect(marginComments(null, 3)).toEqual([]);
    expect(marginComments({ kind: "unavailable" }, 3)).toEqual([]);
  });
});
