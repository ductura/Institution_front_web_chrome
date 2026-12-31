import { expect, it } from "vitest";
import { commentHint } from "./comment-hint";
import { commentsHr } from "./messages.hr";

it("recognises the frequent comments by their words", () => {
  expect(commentHint("Proširi.")).toBe(commentsHr.hint.expand);
  expect(commentHint("Argumentirajte ovu tvrdnju")).toBe(commentsHr.hint.argue);
  expect(commentHint("Nejasno")).toBe(commentsHr.hint.unclear);
  expect(commentHint("Izvor?")).toBe(commentsHr.hint.source);
});

it("says nothing about a comment it does not know", () => {
  for (const text of ["Dobar izvor.", "Odlično.", "Ne proširuj uvod.", "Jasno i argumentirano."]) expect(commentHint(text)).toBeNull();
});
