import { describe, expect, it } from "vitest";

import { publishedDocumentIdOf } from "./published-document";

// Test data only.
const ID = "11111111-1111-4111-8111-111111111111";

describe("publishedDocumentIdOf", () => {
  it("finds the text document for the requested assignment in the student's works", () => {
    const another = { assignmentId: "22222222-2222-4222-8222-222222222222", workId: "work-b" };
    expect(publishedDocumentIdOf(ID, [another, { assignmentId: ID, workId: "work-a" }])).toBe("work-a");
    expect(publishedDocumentIdOf(ID, [another])).toBeNull();
    expect(publishedDocumentIdOf(ID, [])).toBeNull();
  });

  it("leaves slide and spreadsheet works to their own readers", () => {
    expect(publishedDocumentIdOf(ID, [{ assignmentId: ID, workId: "work-a", documentKind: "slides" }])).toBeNull();
    expect(publishedDocumentIdOf(ID, [{ assignmentId: ID, workId: "work-a", documentKind: "text", workKind: "spreadsheet" }])).toBeNull();
    expect(publishedDocumentIdOf(ID, [{ assignmentId: ID, workId: "work-a", workKind: "text" }])).toBe("work-a");
  });
});
