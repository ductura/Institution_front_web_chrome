import { expect, it } from "vitest";
import { FIELD_LABELS, fieldDate, fieldTexts } from "./fields";
import type { DocumentNodeV4, FieldKind, FieldNode } from "./schema";

const field = (kind: FieldKind): FieldNode => ({ type: "field", field: kind });
const text = (value: string) => ({ type: "text" as const, text: value, marks: [] });
const block = (type: string, children: unknown[], more = {}) => ({ type, id: crypto.randomUUID(), children, ...more }) as DocumentNodeV4;

it("writes the date by the clock of Zagreb, in winter and in summer", () => {
  expect(fieldDate("2026-12-31T22:59:59Z")).toBe("31. 12. 2026.");
  expect(fieldDate("2026-12-31T23:00:00Z")).toBe("1. 1. 2027.");
  expect(fieldDate("2026-07-01T22:00:00Z")).toBe("2. 7. 2026.");
  for (const none of [null, undefined, "", "nije vrijeme"]) expect(fieldDate(none)).toBeNull();
});

it("names the chapter above the block, never the title it stands in", () => {
  const fields = Array.from({ length: 6 }, () => field("chapter"));
  const [before, inTitle, below, inBox, inSubtitle, inNext] = fields as [FieldNode, FieldNode, FieldNode, FieldNode, FieldNode, FieldNode];
  const show = fieldTexts({ nodes: [
    block("paragraph", [before]),
    block("heading", [text("Uvod "), inTitle], { level: 1 }),
    block("paragraph", [below]),
    block("box", [block("paragraph", [inBox])], { kind: "example" }),
    block("heading", [text("Pododjeljak "), inSubtitle], { level: 2 }),
    block("heading", [text("Zaključak"), inNext], { level: 1 }),
  ] });
  expect(fields.map(show)).toEqual(["", "", "Uvod", "Uvod", "Uvod", "Uvod"]);
});

it("counts the words as the work does, and names what it cannot know", () => {
  const kinds: FieldKind[] = ["date", "pageCount", "wordCount"];
  const fields = kinds.map(field);
  const nodes = [block("paragraph", [text("Dvije riječi "), ...fields])];
  expect(fields.map(fieldTexts({ nodes }, "2027-01-02T12:00:00Z"))).toEqual(["2. 1. 2027.", FIELD_LABELS.pageCount, "2"]);
  expect(fields.map(fieldTexts({ nodes }))).toEqual([FIELD_LABELS.date, FIELD_LABELS.pageCount, "2"]);
});

it("counts the words of the work once, however many fields show them", () => {
  let read = 0;
  const counted = block("quote", []);
  Object.defineProperty(counted, "children", { enumerable: true, get: () => { read += 1; return [text("Tri riječi ovdje")]; } });
  const reads = (count: number) => {
    read = 0;
    const fields = Array.from({ length: count }, () => field("wordCount"));
    expect(fields.map(fieldTexts({ nodes: [counted, block("paragraph", fields)] }))).toEqual(fields.map(() => "3"));
    return read;
  };
  expect(reads(100)).toBe(reads(1));
});
