// The published grade in the student's list of works (student-work.works.get), through the generated contract.
// Contract vectors only. The field is optional: a server that does not send it yet reads as before.
import { describe, expect, it } from "vitest";

import { createApi } from "./api";
import vectors from "./migration-contract-vectors.generated.json";

type Work = Record<string, unknown>;
type Vector = { route: string; name: string; response: { body: { works: Work[] } } };
const works = (name: string) => (vectors as unknown as Vector[]).find((v) => v.route === "student-work.works.get" && v.name === name)!.response.body.works;
const read = (list: readonly Work[]) =>
  createApi({ baseUrl: "http://localhost", fetchImpl: async () => Response.json({ works: list }) })("student-work.works.get", { params: undefined, query: undefined, body: undefined });

const WITH = works("works-with-published-grade");
const GRADE = WITH[1]!.publishedGrade as Record<string, unknown>;
const graded = (publishedGrade: unknown) => read([{ ...WITH[1], publishedGrade }]);

describe("the published grade in the list of own works", () => {
  it("keeps the grade as the server sent it, and null while none is published", async () => {
    const answer = await read(WITH);
    if (!answer.ok) throw new Error(answer.code);
    expect(answer.body.works.map((work) => work.publishedGrade)).toEqual([
      null,
      { official: false, grade: "4", points: { value: 17.5, max: 20 }, publishedAt: "2027-01-25T09:30:00.000Z" },
    ]);
  });

  it("reads a grade without points", async () => {
    const answer = await graded({ ...GRADE, grade: "pass", points: null });
    expect(answer.ok && answer.body.works[0]!.publishedGrade).toEqual({ ...GRADE, grade: "pass", points: null });
  });

  it("leaves the field absent for a server that does not send it", async () => {
    const answer = await read(works("works"));
    if (!answer.ok) throw new Error(answer.code);
    expect(answer.body.works).toHaveLength(works("works").length);
    expect(answer.body.works.some((work) => "publishedGrade" in work)).toBe(false);
  });

  it.each([
    ["a grade that is not published", { ...GRADE, publishedAt: null }],
    ["a mark of a draft beside the grade", { ...GRADE, published: false }],
    ["the teacher's reason", { ...GRADE, reason: "Izmijenjeni bodovi." }],
    ["an official grade", { ...GRADE, official: true }],
    ["an unknown grade", { ...GRADE, grade: "6" }],
  ])("refuses an answer with %s", async (_name, grade) => {
    expect((await graded(grade)).ok).toBe(false);
  });
});
