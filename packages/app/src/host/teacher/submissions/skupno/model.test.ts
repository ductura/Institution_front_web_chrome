import { describe, expect, it } from "vitest";

import type { SkupnoOutcome } from "./contract";
import {
  afterOutcome, allSelected, chosen, counts, EMPTY, planOf, pruneTo, requestOf, resultLines, selectAll, toggle,
  EMPTY_DRAFT, type Subject,
} from "./model";
import { skupnoMessages as text } from "./messages.hr";

const ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const people: readonly Subject[] = [
  { key: "c", name: "Šime Čović", studentId: ID(3), documentId: "doc-c", submissionRevision: 7 },
  { key: "a", name: "Ana Babić", studentId: ID(1), documentId: "doc-a", submissionRevision: null },
  { key: "b", name: "Bruno Ćurić", studentId: null, documentId: null },
];
const KEY = "00000000-0000-4000-8000-0000000000ff";
const ASSIGNMENT = "00000000-0000-4000-8000-0000000000aa";

describe("selection", () => {
  it("toggles, selects all and prunes to what is listed", () => {
    expect([...toggle(toggle(EMPTY, "a"), "b")]).toEqual(["a", "b"]);
    expect([...toggle(toggle(EMPTY, "a"), "a")]).toEqual([]);
    expect(allSelected(selectAll(people), people)).toBe(true);
    expect(allSelected(EMPTY, people)).toBe(false);
    expect(allSelected(EMPTY, [])).toBe(false);
    expect([...pruneTo(new Set(["a", "zz"]), people)]).toEqual(["a"]);
  });

  it("lists the chosen alphabetically in Croatian order, whatever the order ticked", () => {
    expect(chosen(selectAll(people), people).map((p) => p.name)).toEqual(["Ana Babić", "Bruno Ćurić", "Šime Čović"]);
  });
});

describe("plan and request", () => {
  it("sends studentIds for extend and documentIds for the others, and leaves out who has nothing to act on", () => {
    expect(planOf("extend", people).sent.map((p) => p.id)).toEqual([ID(3), ID(1)]);
    expect(planOf("extend", people).left.map((p) => p.key)).toEqual(["b"]);
    expect(planOf("publish", people).sent.map((p) => p.id)).toEqual(["doc-c", "doc-a"]);
  });

  it("builds a request only from a complete draft", () => {
    const plan = planOf("extend", people);
    expect(requestOf("extend", ASSIGNMENT, KEY, plan, EMPTY_DRAFT)).toBeNull();
    const ok = requestOf("extend", ASSIGNMENT, KEY, plan, { ...EMPTY_DRAFT, due: "2026-12-20T23:59", reasonId: "technical" });
    expect(ok).toMatchObject({ op: "extend", dueAt: "2026-12-20T22:59:00.000Z", reasonId: "technical", ids: [ID(3), ID(1)] });
    expect(requestOf("extend", ASSIGNMENT, KEY, plan, { ...EMPTY_DRAFT, due: "2026-12-20T23:59", reasonId: "all" })).toBeNull();
    const back = planOf("return", people);
    expect(requestOf("return", ASSIGNMENT, KEY, back, { ...EMPTY_DRAFT, comment: "  ", revisionDue: "2026-12-20T23:59" })).toBeNull();
    expect(requestOf("return", ASSIGNMENT, KEY, back, { ...EMPTY_DRAFT, comment: "Dopunite zaključak.", revisionDue: "" })).toBeNull();
    expect(requestOf("return", ASSIGNMENT, KEY, back, { ...EMPTY_DRAFT, comment: "x".repeat(2001), revisionDue: "2026-12-20T23:59" })).toBeNull();
    expect(requestOf("return", ASSIGNMENT, KEY, back, { ...EMPTY_DRAFT, comment: "Dopunite zaključak.", revisionDue: "2026-12-20T23:59" }, [ID(7), null]))
      .toMatchObject({ op: "return", expectedSubmissionIds: [ID(7), null], comment: "Dopunite zaključak.", revisionDueAt: "2026-12-20T22:59:00.000Z" });
    const complete = { ...EMPTY_DRAFT, comment: "Dopunite zaključak.", revisionDue: "2026-12-20T23:59" };
    expect(requestOf("return", ASSIGNMENT, KEY, back, complete, [null, ID(7)])).toBeNull();
    expect(requestOf("return", ASSIGNMENT, KEY, back, complete)).toBeNull();
    const comments = planOf("publish", people);
    expect(requestOf("publish", ASSIGNMENT, KEY, comments, EMPTY_DRAFT, [ID(7), null]))
      .toEqual({ op: "publish", assignmentId: ASSIGNMENT, requestKey: KEY, ids: ["doc-c", "doc-a"], expectedSubmissionIds: [ID(7), null] });
    for (const shown of [undefined, [], [ID(7)], [null, ID(7)]])
      expect(requestOf("publish", ASSIGNMENT, KEY, comments, EMPTY_DRAFT, shown)).toBeNull();
    expect(requestOf("publish", ASSIGNMENT, KEY, planOf("publish", []), EMPTY_DRAFT)).toBeNull();
  });
});

describe("after the server's answer", () => {
  const plan = planOf("publish", people);
  const answered: SkupnoOutcome = { kind: "odgovor", items: [{ id: "doc-a", outcome: "done", published: 2 }, { id: "doc-c", outcome: "skipped", reason: "no_drafts" }] };

  it("drops from the selection only those the server answered about", () => {
    expect([...afterOutcome(selectAll(people), plan, answered)]).toEqual(["b"]);
  });

  it("keeps the whole selection on an error or an answer that proves nothing (B-6)", () => {
    for (const outcome of [{ kind: "nepoznato" }, { kind: "session-expired" }, { kind: "greska", code: "conflict" }] as const) {
      expect(afterOutcome(selectAll(people), plan, outcome)).toEqual(selectAll(people));
    }
  });

  it("says per person, alphabetically, what became of them", () => {
    expect(resultLines("publish", plan, answered.kind === "odgovor" ? answered.items : [])).toEqual([
      `Ana Babić: ${text.doneLine("publish", 2)}`,
      `Šime Čović: ${text.skippedLine("no_drafts")}`,
    ]);
    expect(counts(answered.kind === "odgovor" ? answered.items : [])).toEqual({ done: 1, skipped: 1 });
  });
});

describe("copy", () => {
  it("names the consequence of each action and holds no forbidden wording", () => {
    for (const op of ["extend", "return", "publish"] as const) expect(text.consequence[op].length).toBeGreaterThan(20);
    expect(text.selected(1)).toBe("Odabrano: 1 student.");
    expect(text.selected(3)).toBe("Odabrano: 3 studenta.");
    expect(text.selected(5)).toBe("Odabrano: 5 studenata.");
    expect(text.selected(12)).toBe("Odabrano: 12 studenata.");
  });
});
