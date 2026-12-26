import { expect, it } from "vitest";

import * as student from "./student/interview/model";
import * as teacher from "./teacher/interview/model";

it("gives both sides of an invitation the same question order and paragraph references", () => {
  const questions = ["7", null, "p-3", "001"].map((paragraphRef, index) => ({
    id: String(index), paragraphRef, questionText: "Kako ste to provjerili?",
    createdAt: "2026-11-20T10:00:00.000Z", mine: false,
  }));
  const invited = questions.map(({ id, paragraphRef, questionText }) => ({ id, paragraphRef, text: questionText }));
  const expected = teacher.orderedQuestions(questions).map(q => [q.id, teacher.paragraphLabel(q.paragraphRef)]);
  expect(expected).toEqual([["1", "Opće pitanje"], ["0", "Odlomak 7"], ["2", "p-3"], ["3", "Odlomak 001"]]);
  expect(student.orderedQuestions(invited).map(q => [q.id, student.paragraphLabel(q.paragraphRef)])).toEqual(expected);
});
