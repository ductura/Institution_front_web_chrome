import { describe, expect, it } from "vitest";

import { changesLine, changesText, roundNotice, roundOf } from "./review-model";

const request = (number: number, state: string) => ({ number, state }) as never;

describe("roundOf", () => {
  it("has no round without requests or when all are withdrawn", () => {
    expect(roundOf([])).toEqual({ kind: "none" });
    expect(roundOf([request(1, "withdrawn")])).toEqual({ kind: "none" });
  });
  it("is the teacher's turn when a version was sent", () => {
    expect(roundOf([request(1, "accepted"), request(2, "responded")])).toEqual({ kind: "teacher-turn", round: 2, waiting: 1 });
  });
  it("is the student's turn while a request is open or reopened", () => {
    expect(roundOf([request(1, "open"), request(2, "reopened")])).toEqual({ kind: "student-turn", round: 2, open: 2 });
  });
});

describe("roundNotice", () => {
  const view = { kind: "teacher-turn", round: 3, waiting: 1 } as const;
  it("shows the line to the teacher only", () => {
    expect(roundNotice(view, "teacher", "Runda {n} čeka Vaš pregled.")).toBe("Runda 3 čeka Vaš pregled.");
    expect(roundNotice(view, "student", "Runda {n} čeka Vaš pregled.")).toBeNull();
    expect(roundNotice({ kind: "none" }, "teacher", "x")).toBeNull();
  });
});

describe("changesLine and changesText", () => {
  type Change = "added" | "removed" | "unchanged";
  const ready = (fromRevision: number | null, toRevision: number | null, changes: Change[]) =>
    ({ kind: "ready", snapshot: { fromRevision, toRevision, changed: changes.some((c) => c !== "unchanged"),
      blocks: changes.map((change) => ({ kind: "paragraph", text: "t", change })) } }) as never;
  it("counts the changed blocks of the last two sent versions", () => {
    expect(changesLine(ready(1, 2, ["added", "unchanged", "removed", "added"]))).toEqual({ kind: "count", n: 3 });
    expect(changesLine(ready(1, 2, ["unchanged"]))).toEqual({ kind: "count", n: 0 });
  });
  it("names every other state, never as zero changes", () => {
    expect(changesLine(null)).toEqual({ kind: "loading" });
    expect(changesLine(ready(null, null, []))).toEqual({ kind: "none-sent" });
    expect(changesLine(ready(null, 1, []))).toEqual({ kind: "one-sent" });
    expect(changesLine({ kind: "forbidden" })).toEqual({ kind: "forbidden" });
    expect(changesLine({ kind: "unavailable" })).toEqual({ kind: "unavailable" });
  });
  it("inflects izmjena in Croatian", () => {
    expect([0, 1, 2, 4, 5, 11, 12, 21, 22, 25].map(changesText)).toEqual(
      ["Nema izmjena", "1 izmjena", "2 izmjene", "4 izmjene", "5 izmjena", "11 izmjena", "12 izmjena", "21 izmjena", "22 izmjene", "25 izmjena"]);
  });
});
