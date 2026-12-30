import { expect, it } from "vitest";
import type { WordPart } from "../../shared/text-diff/word-diff";
import { changedParagraphs, phrases } from "./submissions";

const textOf = (parts: readonly WordPart[], omit: "added" | "removed") =>
  parts.filter(part => part.kind !== omit).map(part => part.text).join("");

it("keeps every space in its own submission, even when it replaces a word", () => {
  const versions = [
    "Mali stari vrt", "Mali  vrt", "Mali vrt", "Mali mali vrt", "Mali\tvrt", "Mali\n vrt",
    "Mali\u00a0 vrt", "Mali stari  vrt", " Mali vrt", "Mali vrt ", "Mali vrt 🌿", "Mali 🌿 vrt",
  ];
  for (const before of versions) for (const after of versions) {
    if (before === after) continue;
    const rows = changedParagraphs([
      { kind: "paragraph", change: "removed", text: before },
      { kind: "paragraph", change: "added", text: after },
    ]);
    expect(rows).toHaveLength(1);
    expect(textOf(rows[0]!, "added")).toBe(before);
    expect(textOf(rows[0]!, "removed")).toBe(after);
  }
});

it("keeps an unchanged separator when only one side contributes words", () => {
  for (const kind of ["removed", "added"] as const) {
    const parts = [{ kind, text: "stari" }, { kind: "same", text: " " }, { kind, text: "mali" }] as const;
    expect(phrases(parts)).toEqual(parts);
  }
});
