import { describe, expect, it } from "vitest";

import { plainTextFileName, workToPlainText } from "./plain-text";

const t = (text: string) => ({ type: "text", text });
const p = (text: string) => ({ type: "paragraph", content: [t(text)] });

describe("workToPlainText", () => {
  it("puts headings and paragraphs on separate blocks", () => {
    const out = workToPlainText([{ type: "heading", content: [t("Uvod")] }, p("Prvi odlomak šđčćž."), p("Drugi.")]);
    expect(out).toBe("Uvod\n\nPrvi odlomak šđčćž.\n\nDrugi.");
  });
  it("writes lists and tables as text", () => {
    const list = { type: "orderedList", content: [{ type: "listItem", content: [p("a")] }, { type: "listItem", content: [p("b")] }] };
    const table = { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [p("x")] }, { type: "tableCell", content: [p("y")] }] }] };
    expect(workToPlainText([list, table])).toBe("1. a\n2. b\n\nx\ty");
  });
  it("numbers the footnotes at the end and skips empty blocks", () => {
    expect(workToPlainText([p("Tekst."), p("")], [p("Prva."), p("Druga.")])).toBe("Tekst.\n\n1. Prva.\n2. Druga.");
  });
  it("is empty for an empty work", () => {
    expect(workToPlainText([])).toBe("");
  });
});

describe("plainTextFileName", () => {
  it("removes characters a file system refuses and never returns an empty name", () => {
    expect(plainTextFileName('Rad: "o" a/b?')).toBe("Rad o a b.txt");
    expect(plainTextFileName("  ")).toBe("rad.txt");
  });
});
