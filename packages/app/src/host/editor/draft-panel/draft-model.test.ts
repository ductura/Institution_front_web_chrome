import { describe, expect, it } from "vitest";

import { chapterNumberVector, moveChapter } from "../../../../../editor-core/src/outline/index.ts";

import { cleanNote, draftRows, dragSteps, loadNotes, MAX_NOTE_LENGTH, noteStorageKey, pruneNotes, saveNotes, siblingKeys, withNote } from "./draft-model";

// WEB-1609: invented headings only.
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const heading = (n: number, level: 1 | 2 | 3, title: string) => ({ type: "heading" as const, id: id(n), level, children: [{ type: "text" as const, text: title, marks: [] }] });
const para = (n: number, text: string) => ({ type: "paragraph" as const, id: id(n), children: [{ type: "text" as const, text, marks: [] }] });
const work = {
  schemaVersion: 1 as const,
  nodes: [heading(1, 1, "Uvod"), para(2, "a"), heading(3, 1, "Metoda"), heading(4, 2, "Uzorak"), heading(5, 2, "Postupak"), heading(6, 1, "Zaključak")],
};
const entries = [
  { key: id(1), id: id(1), level: 1, number: "1", title: "Uvod" },
  { key: id(3), id: id(3), level: 1, number: "2", title: "Metoda" },
  { key: id(4), id: id(4), level: 2, number: "2.1", title: "Uzorak" },
  { key: id(5), id: id(5), level: 2, number: "2.2", title: "Postupak" },
  { key: id(6), id: id(6), level: 1, number: "3", title: "Zaključak" },
];

describe("moving a chapter", () => {
  it("keeps every block id and renumbers from the projection", () => {
    const moved = moveChapter(work as never, id(3), "up") as unknown as typeof work;
    expect(moved.nodes.map((n) => n.id).sort()).toEqual(work.nodes.map((n) => n.id).sort());
    expect(chapterNumberVector(moved as never)).toEqual([[id(3), "1"], [id(4), "1.1"], [id(5), "1.2"], [id(1), "2"], [id(6), "3"]]);
  });
});

describe("dragSteps", () => {
  it("counts the swaps between siblings", () => {
    expect(dragSteps(entries, id(6), id(1))).toEqual({ direction: "up", times: 2 });
    expect(dragSteps(entries, id(1), id(6))).toEqual({ direction: "down", times: 2 });
    expect(dragSteps(entries, id(5), id(4))).toEqual({ direction: "up", times: 1 });
  });
  it("refuses other levels, other parents and itself", () => {
    expect(dragSteps(entries, id(4), id(1))).toBeNull();
    expect(dragSteps(entries, id(1), id(1))).toBeNull();
    expect(dragSteps(entries, "missing", id(1))).toBeNull();
    expect(siblingKeys(entries, id(4))).toEqual([id(4), id(5)]);
  });
});

describe("chapter notes", () => {
  it("are kept apart from the document: moving and noting change nothing in each other", () => {
    const notes = withNote({}, id(3), "samo za mene");
    const moved = moveChapter(work as never, id(3), "up");
    expect(JSON.stringify(moved)).not.toContain("samo za mene");
    expect(notes[id(3)]).toBe("samo za mene");
    expect(draftRows(entries, notes).find((r) => r.key === id(3))?.hasNote).toBe(true);
  });
  it("are cleaned, limited and dropped when blank or when the chapter is gone", () => {
    expect(cleanNote("a\u0000b")).toBe("ab");
    expect(cleanNote("x".repeat(MAX_NOTE_LENGTH + 5))).toHaveLength(MAX_NOTE_LENGTH);
    expect(withNote({ [id(1)]: "x" }, id(1), "  ")).toEqual({});
    expect(pruneNotes({ [id(1)]: "x", [id(9)]: "y" }, [id(1)])).toEqual({ [id(1)]: "x" });
  });
  it("round-trip through storage and survive broken storage", () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    expect(saveNotes(storage, "w1", { [id(1)]: "bilješka" })).toBe(true);
    expect(loadNotes(storage, "w1")).toEqual({ [id(1)]: "bilješka" });
    expect(loadNotes(storage, "w2")).toEqual({});
    data.set(noteStorageKey("w3"), "{broken");
    expect(loadNotes(storage, "w3")).toEqual({});
    data.set(noteStorageKey("w4"), "[1]");
    expect(loadNotes(storage, "w4")).toEqual({});
    expect(saveNotes(null, "w1", {})).toBe(false);
    expect(saveNotes({ getItem: () => null, setItem: () => { throw new Error("full"); } }, "w1", {})).toBe(false);
  });
});

// F4-PM2-R15: the plan on the server. Invented headings and terms only.
import { cleanLine, countCutNotes, documentIdOfWorkPartsKey, MAX_QUESTION_LENGTH, EMPTY_PLAN, MAX_DEFINITION_LENGTH, MAX_TERM_LENGTH, planBody, planFromServer, threadRows, withoutTerm, withPurpose, withQuestion, withTerm, mergePlan, samePlan, splitOldNotes, planFromStore, type DraftPlan } from "./draft-model";

describe("the plan of the Draft panel", () => {
  it("reads the server's answer and drops what is malformed", () => {
    const plan = planFromServer({ question: "Zašto ljeto?", purposes: [{ nodeId: id(1), purpose: "uvod" }, { nodeId: 5 }], terms: [{ term: "RAM", definition: "memorija", kind: "abbreviation" }, { term: "x", definition: "y", kind: "other" }], updatedAt: null });
    expect(plan).toEqual({ question: "Zašto ljeto?", purposes: { [id(1)]: "uvod" }, terms: [{ term: "RAM", definition: "memorija", kind: "abbreviation" }] });
    expect(planFromServer(null)).toEqual(EMPTY_PLAN);
    expect(planFromServer({ question: "", purposes: "x", terms: 3 })).toEqual(EMPTY_PLAN);
  });
  it("keeps a purpose even when the chapter is missing from the list right now; only beyond 200 do missing chapters go first", () => {
    const plan = withPurpose(withPurpose(EMPTY_PLAN, id(1), `${"a".repeat(400)}  `), id(3), "druga");
    const body = planBody(plan, [id(1)]);
    expect(body.purposes).toHaveLength(2);
    expect(body.purposes.find((p) => p.nodeId === id(1))!.purpose).toHaveLength(MAX_NOTE_LENGTH);
    expect(planBody({ ...EMPTY_PLAN, purposes: { "not-an-id": "x" } }).purposes).toEqual([]);
    const many: Record<string, string> = {};
    for (let i = 0; i < 201; i += 1) many[id(i)] = "x";
    const kept = planBody({ ...EMPTY_PLAN, purposes: many }, [id(200)]).purposes;
    expect(kept).toHaveLength(200);
    expect(kept[0]!.nodeId).toBe(id(200));
  });
  it("never cuts inside a surrogate pair and drops lone halves, as the server refuses them", () => {
    const emoji = "😀";
    const cut = cleanLine(`${"a".repeat(MAX_TERM_LENGTH - 1)}${emoji}${emoji}`, MAX_TERM_LENGTH);
    expect(Array.from(cut)).toHaveLength(MAX_TERM_LENGTH);
    expect(cut.endsWith(emoji)).toBe(true);
    expect(cleanLine("a\uD83Db", 10)).toBe("ab");
    expect(cleanLine("a\uDE00b", 10)).toBe("ab");
    const note = planBody({ ...EMPTY_PLAN, purposes: { [id(1)]: `${"b".repeat(MAX_NOTE_LENGTH - 1)}${emoji}x` } }).purposes[0]!.purpose;
    expect(Array.from(note)).toHaveLength(MAX_NOTE_LENGTH);
    expect(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(note)).toBe(false);
    expect(withQuestion(EMPTY_PLAN, `${"q".repeat(MAX_QUESTION_LENGTH - 1)}${emoji}${emoji}`).question).toSatisfy((q: string) => Array.from(q).length === MAX_QUESTION_LENGTH);
  });
  it("counts the old notes that are longer than the plan keeps", () => {
    const storage = { getItem: () => JSON.stringify({ [id(1)]: "x".repeat(MAX_NOTE_LENGTH + 1), [id(3)]: "kratka" }), setItem: () => undefined };
    expect(countCutNotes(storage, "w")).toBe(1);
    expect(countCutNotes(null, "w")).toBe(0);
  });
  it("a purpose cannot start or end with a blank, as the server refuses it", () => {
    const body = planBody({ ...EMPTY_PLAN, purposes: { [id(1)]: "  ab  " } });
    expect(body.purposes[0]!.purpose).toBe("ab");
  });
  it("blank question is null", () => {
    expect(withQuestion(EMPTY_PLAN, "   ").question).toBeNull();
    expect(planBody(withQuestion(EMPTY_PLAN, " tko? ")).question).toBe("tko?");
  });
  it("keys a term by its spelling, updates its definition and kind, and refuses blanks", () => {
    let plan = withTerm(EMPTY_PLAN, { term: "Ljeto", definition: "godišnje doba", kind: "term" });
    plan = withTerm(plan, { term: "ljeto", definition: "toplo doba", kind: "term" });
    expect(plan.terms.map((t) => [t.kind, t.definition])).toEqual([["term", "toplo doba"]]);
    plan = withTerm(plan, { term: "Ljeto", definition: "kratica?", kind: "abbreviation" });
    expect(plan.terms.map((t) => [t.kind, t.definition])).toEqual([["abbreviation", "kratica?"]]);
    expect(withTerm(plan, { term: " ", definition: "x", kind: "term" })).toBe(plan);
    expect(withTerm(plan, { term: "x", definition: "", kind: "term" })).toBe(plan);
    expect(withoutTerm(plan, "abbreviation", "Ljeto").terms).toHaveLength(0);
    const long = withTerm(EMPTY_PLAN, { term: "t".repeat(200), definition: "d".repeat(900), kind: "term" });
    expect(long.terms[0]!.term).toHaveLength(MAX_TERM_LENGTH);
    expect(long.terms[0]!.definition).toHaveLength(MAX_DEFINITION_LENGTH);
  });
  it("the Nit lists the chapters that have a purpose, in document order", () => {
    const plan = withPurpose(withPurpose(EMPTY_PLAN, id(6), "kraj"), id(1), "početak");
    expect(threadRows(entries, plan).map((r) => [r.number, r.purpose])).toEqual([["1", "početak"], ["3", "kraj"]]);
  });
  it("reads the document id out of the toolbar's work-parts key", () => {
    expect(documentIdOfWorkPartsKey('ductura.editor.work-parts:["scope","doc-1"]')).toBe("doc-1");
    expect(documentIdOfWorkPartsKey("k")).toBeNull();
    expect(documentIdOfWorkPartsKey("ductura.editor.work-parts:{broken")).toBeNull();
    expect(documentIdOfWorkPartsKey('ductura.editor.work-parts:["scope"]')).toBeNull();
  });
});

describe("withPurpose beyond the server's 200", () => {
  const full = () => Object.fromEntries(Array.from({ length: 200 }, (_, i) => [id(i + 1), `s${i}`]));
  it("refuses a purpose for a 201st chapter and gives the same plan back", () => {
    const plan = { ...EMPTY_PLAN, purposes: full() };
    expect(withPurpose(plan, id(500), "nova")).toBe(plan);
  });
  it("still edits or clears an existing purpose when full", () => {
    const plan = { ...EMPTY_PLAN, purposes: full() };
    expect(withPurpose(plan, id(1), "izmijenjeno").purposes[id(1)]).toBe("izmijenjeno");
    expect(id(1) in withPurpose(plan, id(1), "").purposes).toBe(false);
  });
  it("gives up purposes of deleted chapters to make room", () => {
    const plan = { ...EMPTY_PLAN, purposes: full() };
    const next = withPurpose(plan, id(500), "nova", [id(500), id(2)]);
    expect(next.purposes[id(500)]).toBe("nova");
    expect(Object.keys(next.purposes).sort()).toEqual([id(2), id(500)].sort());
  });
});

describe("plan merge for two tabs (F4-PM2-R15, WEB#1284)", () => {
  const u = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const base: DraftPlan = { question: "q", purposes: { [u(1)]: "a", [u(2)]: "b" }, terms: [{ term: "Nit", definition: "d", kind: "term" }] };
  it("keeps what the other tab changed and puts this tab's change over it", () => {
    const server: DraftPlan = { question: "q2", purposes: { [u(1)]: "a2", [u(2)]: "b" }, terms: [...base.terms, { term: "RAM", definition: "m", kind: "abbreviation" }] };
    const local: DraftPlan = { ...base, purposes: { [u(1)]: "a" }, terms: [{ term: "Nit", definition: "nova", kind: "term" }] };
    expect(mergePlan(base, local, server)).toEqual({
      question: "q2",
      purposes: { [u(1)]: "a2" },
      terms: [{ term: "Nit", definition: "nova", kind: "term" }, { term: "RAM", definition: "m", kind: "abbreviation" }],
    });
  });
  it("an unchanged view gives the server's plan; a removed term stays removed", () => {
    const server: DraftPlan = { ...base, question: "q3" };
    expect(mergePlan(base, base, server)).toEqual(server);
    expect(mergePlan(base, { ...base, terms: [] }, server).terms).toEqual([]);
  });
  it("samePlan ignores order, not content", () => {
    const flipped: DraftPlan = { ...base, purposes: { [u(2)]: "b", [u(1)]: "a" } };
    expect(samePlan(base, flipped)).toBe(true);
    expect(samePlan(base, { ...base, question: "x" })).toBe(false);
  });
  it("splitOldNotes moves 200, chapters still in the work first, and lists the rest", () => {
    const notes = Object.fromEntries(Array.from({ length: 202 }, (_, i) => [u(i + 1), `n${i + 1}`]));
    const { moved, left } = splitOldNotes(notes, [u(202)]);
    expect(Object.keys(moved)).toHaveLength(200);
    expect(moved[u(202)]).toBe("n202");
    expect(left.map(([k]) => k)).toEqual([u(200), u(201)]);
  });
  it("planFromStore refuses a malformed copy", () => {
    expect(planFromStore({ question: 1, purposes: {}, terms: [] })).toBeNull();
    expect(planFromStore({ question: null, purposes: [], terms: [] })).toBeNull();
    expect(planFromStore(base)).toEqual(base);
  });
});
