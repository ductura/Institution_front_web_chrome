// ED-POB-169: ImportHost and SpellingHost are siblings under the session controls. With the same
// key React may keep the previous document's instance; each key must be its own and still change
// with the document, so that no state of the previous one stays.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const work = readFileSync(join(import.meta.dirname, "WorkEditorPage.tsx"), "utf8");
const keyOf = (host: string) => new RegExp(`<${host} key=\\{(.*?)\\} studentId|<${host} key=\\{(.*?)\\} workId`).exec(work)?.slice(1).find(Boolean);

describe("per-document hosts in the student's editor", () => {
  const keys = ["ImportHost", "SpellingHost"].map(keyOf);
  it("have different keys", () => {
    expect(new Set(keys).size).toBe(keys.length);
  });
  it("are remounted when the document changes", () => {
    for (const key of keys) expect(key).toContain("documentId");
  });
});
