import { describe, expect, it } from "vitest";

import { checkList, draftsOf, instantOf, move, sameList, type Draft, type Window } from "./model";

const W: Window = { opensAt: "2026-10-01T08:00:00.000Z", dueAt: "2026-12-20T22:59:00.000Z" };
const line = (key: string, day: string, over: Partial<Draft> = {}): Draft => ({ key, id: null, title: `Etapa ${key}`, description: "", day, dueAt: null, ...over });

describe("checkList", () => {
  it("accepts a list with non-decreasing deadlines inside the window and builds the body", () => {
    const r = checkList([line("a", "2026-11-01"), line("b", "2026-11-01"), line("c", "2026-12-01")], W);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.body.map((m) => m.dueAt)).toEqual(["2026-11-01T22:59:00.000Z", "2026-11-01T22:59:00.000Z", "2026-12-01T22:59:00.000Z"]);
      expect(r.body[0]).not.toHaveProperty("id");
    }
  });
  it("an empty list is valid", () => { expect(checkList([], W)).toEqual({ ok: true, body: [] }); });
  it("refuses more than 20 stages", () => {
    const many = Array.from({ length: 21 }, (_, i) => line(String(i), "2026-11-01"));
    const r = checkList(many, W);
    expect(r).toMatchObject({ ok: false, list: "tooMany" });
    expect(checkList(many.slice(0, 20), W).ok).toBe(true);
  });
  it("title: empty and over 200 are refused, 200 is fine", () => {
    expect(checkList([line("a", "2026-11-01", { title: "   " })], W)).toMatchObject({ ok: false });
    expect(checkList([line("a", "2026-11-01", { title: "x".repeat(201) })], W).ok).toBe(false);
    expect(checkList([line("a", "2026-11-01", { title: "x".repeat(200) })], W).ok).toBe(true);
  });
  it("description: 2000 is fine, 2001 is refused", () => {
    expect(checkList([line("a", "2026-11-01", { description: "d".repeat(2000) })], W).ok).toBe(true);
    const r = checkList([line("a", "2026-11-01", { description: "d".repeat(2001) })], W);
    expect(r.ok === false && r.lines.get("a")).toBe("descriptionLong");
  });
  it("a deadline before the opening or after the assignment's deadline is refused", () => {
    const r = checkList([line("a", "2026-09-30"), line("b", "2026-12-21")], W);
    expect(r.ok === false && [r.lines.get("a"), r.lines.get("b")]).toEqual(["beforeOpen", "afterDue"]);
  });
  it("a deadline earlier than the one before it is refused; a missing day too", () => {
    const r = checkList([line("a", "2026-12-01"), line("b", "2026-11-01"), line("c", "")], W);
    expect(r.ok === false && [r.lines.get("a"), r.lines.get("b"), r.lines.get("c")]).toEqual([undefined, "backwards", "noDay"]);
  });
  it("on the assignment's own last day the end of day is capped at its deadline", () => {
    expect(instantOf(line("a", "2026-12-20"), W)).toBe(W.dueAt);
    expect(checkList([line("a", "2026-12-20")], W).ok).toBe(true);
  });
  it("an untouched server line keeps its instant and id", () => {
    const [d] = draftsOf([{ id: "6f1d3c52-8c1a-4b7e-9d2f-0a1b2c3d4e5f", title: "Nacrt", description: "", dueAt: "2026-11-10T09:30:00.000Z" }]);
    const r = checkList([d!], W);
    expect(r.ok && r.body[0]).toEqual({ id: "6f1d3c52-8c1a-4b7e-9d2f-0a1b2c3d4e5f", title: "Nacrt", description: "", dueAt: "2026-11-10T09:30:00.000Z" });
  });
});

describe("move and sameList", () => {
  it("moves by one and stays put at the ends", () => {
    expect(move(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"]);
    expect(move(["a", "b", "c"], 1, 1)).toEqual(["a", "c", "b"]);
    expect(move(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(move(["a", "b"], 1, 1)).toEqual(["a", "b"]);
  });
  it("sameList sees order, text and day", () => {
    const a = [line("a", "2026-11-01"), line("b", "2026-11-02")];
    expect(sameList(a, [...a])).toBe(true);
    expect(sameList(a, move(a, 0, 1))).toBe(false);
    expect(sameList(a, [a[0]!, { ...a[1]!, title: "Druga" }])).toBe(false);
  });
});
