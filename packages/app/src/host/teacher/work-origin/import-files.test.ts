import { describe, expect, it } from "vitest";

import { fileNameAt, type ImportFile } from "./import-files";

const at = "2026-11-02T10:00:00.000Z";
const file = (confirmedAt: string | null, fileName: string | null, state = "confirmed"): ImportFile => ({ state, confirmedAt, fileName });

describe("the name of an imported file", () => {
  it("is the one of the single confirmed import at that moment", () => {
    expect(fileNameAt([file("2026-11-02T10:00:20.000Z", "biljeske.docx"), file("2026-11-03T10:00:00.000Z", "drugo.pdf")], at)).toBe("biljeske.docx");
  });
  it("is left out when the server hides it", () => {
    expect(fileNameAt([file(at, null)], at)).toBeNull();
  });
  it("is never guessed: two imports there, an unconfirmed one or none", () => {
    expect(fileNameAt([file(at, "a.docx"), file(at, "b.docx")], at)).toBeNull();
    expect(fileNameAt([file(null, "a.docx", "pending"), file(at, "b.docx", "expired")], at)).toBeNull();
    expect(fileNameAt([file("2026-11-02T10:05:00.000Z", "a.docx")], at)).toBeNull();
  });
});
