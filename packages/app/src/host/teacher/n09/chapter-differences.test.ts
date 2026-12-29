import { expect, it } from "vitest";
import { replayBlocks } from "@/components/replay/replay-view";
import type { DocumentNodeV3 } from "@/domain/document";
import { canonicalToTiptapV4, canonicalToTiptapV5 } from "@/editor/interop-v4";
import { chapterDifferences, START } from "./chapter-differences";
import { comparePages } from "../../shared/work-paper/comparison";

const block = (id: string, text: string, type: "paragraph" | "heading" = "paragraph", marks: string[] = []) =>
  ({ id, type, ...(type === "heading" ? { level: 1 } : {}), children: [{ type: "text", text, marks }] }) as unknown as DocumentNodeV3;
const compare = (before: DocumentNodeV3[], after: DocumentNodeV3[]) => chapterDifferences(before, after, comparePages(before, after));

it("counts added and removed characters in the chapter that holds them", () => {
  const before = [block("a", "Predgovor"), block("h1", "Uvod", "heading"), block("b", "Isto"), block("h2", "Kraj", "heading"), block("c", "Staro")];
  const after = [block("a", "Predgovor"), block("h1", "Uvod", "heading"), block("b", "Isto 🌱"), block("h2", "Kraj", "heading")];
  expect(compare(before, after).map(({ key, label, added, removed, changed }) => ({ key, label, added, removed, changed }))).toEqual([
    { key: START, label: null, added: 0, removed: 0, changed: false },
    { key: "h1", label: "Uvod", added: 2, removed: 0, changed: true },
    { key: "h2", label: "Kraj", added: 0, removed: 5, changed: true },
  ]);
});

it("keeps a removed chapter beside its old neighbour and takes a renamed heading from the later version", () => {
  const before = [block("h1", "Uvod", "heading"), block("x", "Metode", "heading"), block("h2", "Kraj", "heading")];
  const after = [block("h1", "Početak", "heading"), block("h2", "Kraj", "heading"), block("y", "Prilozi", "heading")];
  const rows = compare(before, after);
  expect(rows.map(r => r.label)).toEqual(["Početak", "Metode", "Kraj", "Prilozi"]);
  expect(rows.map(r => [r.before.length, r.after.length])).toEqual([[1, 1], [1, 0], [1, 1], [0, 1]]);
});

it("reports formatting and order as changes without added or removed text", () => {
  const h = block("h", "Uvod", "heading");
  const rows = (after: DocumentNodeV3[]) => compare([h, block("a", "Prvi"), block("b", "Drugi")], after)[0];
  expect(rows([h, block("a", "Prvi", "paragraph", ["bold"]), block("b", "Drugi")])).toMatchObject({ added: 0, removed: 0, changed: true });
  expect(rows([h, block("b", "Drugi"), block("a", "Prvi")])).toMatchObject({ added: 0, removed: 0, changed: true });
  expect(rows([h, block("a", "Prvi"), block("b", "Drugi")])).toMatchObject({ added: 0, removed: 0, changed: false });
});

const chapter = (id: string, label: string, text: string) => [block(id, label, "heading"), block(id + "-text", text)];

it("marks a chapter that moved and leaves the others alone", () => {
  const intro = chapter("h1", "Uvod", "Prvi");
  const methods = [...chapter("h2", "Metode", "Drugi"), block("m", "Još")];
  const end = chapter("h3", "Kraj", "Treći");
  const rows = compare([...intro, ...methods, ...end], [...methods, ...intro, ...end]);
  expect(rows.map(({ key, moved, edited, changed, added, removed }) => ({ key, moved, edited, changed, added, removed }))).toEqual([
    { key: "h2", moved: false, edited: false, changed: false, added: 0, removed: 0 },
    { key: "h1", moved: true, edited: false, changed: true, added: 0, removed: 0 },
    { key: "h3", moved: false, edited: false, changed: false, added: 0, removed: 0 },
  ]);
});

it("does not call a chapter moved because another was added or removed", () => {
  const [intro, end] = [chapter("h1", "Uvod", "Prvi"), chapter("h3", "Kraj", "Treći")];
  expect(compare([...intro, ...end], [...intro, ...chapter("h2", "Metode", "Drugi"), ...end]).some(row => row.moved)).toBe(false);
  expect(compare([...intro, ...end], end).some(row => row.moved)).toBe(false);
});

const ID = { text: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", table: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", formula: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" };
const text = (value: string) => ({ type: "text", text: value, marks: [] });
/** Blocks as the replay builds them, so tables and formulas keep their own content. */
const rich = (...nodes: object[]) => replayBlocks(canonicalToTiptapV4({ schemaVersion: 4, sources: [], nodes } as never))!;
const table = (cell: string, title = "Uzorak") => ({ type: "table", id: ID.table, rows: [["Skupina", "Broj"], ["Prva", cell]], header: true, stripes: false, landscape: false, title });

it("counts text in a table, also beside another change", () => {
  const [row] = compare(rich({ type: "paragraph", id: ID.text, children: [text("Opis")] }, table("12")),
    rich({ type: "paragraph", id: ID.text, children: [text("Opis!")] }, table("12 osoba", "Uzorak rada")));
  expect(row).toMatchObject({ added: 1 + 6 + 5, removed: 0, changed: true, formula: false, unmarked: true });
});

it("counts text in a footnote", () => {
  const note = (value: string) => rich({ type: "paragraph", id: ID.text, children: [text("Opis"), { type: "footnote", text: value }] });
  expect(compare(note("Vidi prilog."), note("Vidi prilog. Drugi dio."))[0]).toMatchObject({ added: 11, removed: 0, changed: true, unmarked: true });
});

it("says that a formula differs instead of counting its notation", () => {
  const formula = (tex: string) => rich({ type: "formula", id: ID.formula, tex });
  const inline = (tex: string) => rich({ type: "paragraph", id: ID.text, children: [text("Neka je "), { type: "inlineFormula", tex }] });
  expect(compare(formula("a+b"), formula("a+b+c"))[0]).toMatchObject({ added: 0, removed: 0, changed: true, formula: true, unmarked: false });
  expect(compare(inline("x"), inline("y"))[0]).toMatchObject({ changed: true, formula: true });
  expect(compare(formula("a+b"), formula("a+b"))[0]).toMatchObject({ changed: false, formula: false });
});

it("pairs changed standalone formulas by unique id across the whole work, never position", () => {
  const formula = (id: string, tex: string) => rich({ type: "formula", id, tex })[0]!;
  const a = formula(ID.formula, "a"), b = formula(ID.text, "b");
  const x = formula(ID.formula, "x"), y = formula(ID.text, "y");
  expect(compare([a, b], [y, x])[0]?.formulas).toEqual([
    { id: ID.text, first: "b", second: "y", sameChapter: true },
    { id: ID.formula, first: "a", second: "x", sameChapter: true },
  ]);
  const heading = block("h", "Kraj", "heading");
  for (const [first, second] of [
    [[a], [a]], [[a], [b]], [[a], []], [[], [b]],
    [[a, heading, a], [x]], [[a], [x, heading, block(ID.formula, "Isto")]],
  ] as const) {
    expect(compare([...first], [...second]).flatMap(c => c.formulas)).toEqual([]);
  }
  expect(compare([a, heading], [heading, x])[1]?.formulas[0]?.sameChapter).toBe(false);
});

it("shows both LaTeX values for the sole changed formula in an otherwise identical paragraph", () => {
  const expression = (tex: string) => rich({ type: "paragraph", id: ID.text, children: [text("Izraz u retku glasi: "), { type: "inlineFormula", tex }] });
  const a = expression("x^{2}"), b = expression("x^{3}");
  expect(compare(a, b)[0]).toMatchObject({
    added: 0, removed: 0, formula: true,
    formulas: [{ id: ID.text, first: "x^{2}", second: "x^{3}", sameChapter: true }],
  });
  expect(compare(b, a)[0]?.formulas).toEqual([{ id: ID.text, first: "x^{3}", second: "x^{2}", sameChapter: true }]);
});

it("does not infer an inline pair when the paragraph, position, surrounding content or kind differs", () => {
  const inline = (tex: string) => ({ type: "inlineFormula", tex });
  const paragraph = (...children: object[]) => rich({ type: "paragraph", id: ID.text, children });
  const a = paragraph(text("Za "), inline("x"), text(" vrijedi."));
  const b = paragraph(text("Za "), inline("y"), text(" vrijedi."));
  const other = rich({ type: "paragraph", id: ID.table, children: [text("Za "), inline("y"), text(" vrijedi.")] });
  const standalone = rich({ type: "formula", id: ID.text, tex: "y" });
  const two = (tex: string) => paragraph(inline("a"), text(" i "), inline(tex));
  for (const [first, second] of [
    [a, [block("h", "Kraj", "heading"), ...b]],
    [a, a], [a, other], [a, standalone], [standalone, a], [two("x"), two("y")], [a, two("y")],
    [a, paragraph(inline("y"), text("Za "), text(" vrijedi."))],
    [a, paragraph(text("Za "), inline("y"), text(" ne vrijedi."))],
    [a, paragraph({ ...text("Za "), marks: ["bold"] }, inline("y"), text(" vrijedi."))],
    [[...a, block(ID.text, "Još")], b], [a, [...b, block(ID.text, "Još")]],
  ] as const) {
    expect(compare([...first], [...second]).flatMap(c => c.formulas)).toEqual([]);
  }
});

for (const version of [4, 5] as const) {
  const blocks = (...nodes: object[]) => replayBlocks((version === 4 ? canonicalToTiptapV4 : canonicalToTiptapV5)(
    { schemaVersion: version, sources: [], nodes } as never))!;
  const part = (id: string, ...values: string[]) => ({ type: "paragraph", id,
    children: [text("Isto "), ...values.map(tex => ({ type: "inlineFormula", tex }))] });
  const box = (...children: object[]) => ({ type: "box", id: ID.table, kind: "definition", children });
  const sample = (tex: string) => blocks(box(part(ID.text, tex), part(ID.formula)));
  it("pairs only the same unambiguous inline slot in a box in V" + version, () => {
    const first = sample("x"), second = sample("y");
    expect(compare(first, second)[0]).toMatchObject({
      formula: true, added: 0, removed: 0, formulas: [{ id: ID.text, first: "x", second: "y", sameChapter: true }],
    });
    expect(compare(second, first)[0]?.formulas[0]).toMatchObject({ first: "y", second: "x" });
    expect(compare(first, first)[0]?.formula).toBe(false);
    const moved = blocks(box(part(ID.text), part(ID.formula, "x")));
    expect(compare(first, moved)[0]).toMatchObject({
      formula: true, formulas: [], unpaired: { first: ["x"], second: ["x"] },
    });
  });
  it("preserves separate duplicate expressions alongside a pair in V" + version, () => {
    const first = blocks(box(part(ID.text, "x"), part(ID.formula, "a", "a")));
    const second = blocks(box(part(ID.text, "y"), part(ID.formula, "a", "b c")));
    const row = compare(first, second)[0]!;
    expect(row.formulas).toEqual([{ id: ID.text, first: "x", second: "y", sameChapter: true }]);
    expect(row.unpaired).toEqual({ first: ["a", "a"], second: ["a", "b c"] });
  });
  it("does not pair a changed box, changed context, ambiguous id or moved expression in V" + version, () => {
    const first = sample("x");
    for (const second of [
      blocks({ ...box(part(ID.text, "y")), id: ID.formula }),
      blocks({ ...box(part(ID.text, "y")), kind: "example" }),
      blocks(box(part(ID.formula), part(ID.text, "y"))),
      blocks(box(part(ID.text, "y", "z"))),
      blocks(box({ ...part(ID.text), children: [text("Drugo "), { type: "inlineFormula", tex: "y" }] })),
      blocks(part(ID.text, "y")),
      [...sample("y"), block(ID.text, "Isto")], [...sample("y"), block(ID.table, "Isto")],
      [block("h", "Kraj", "heading"), ...sample("y")],
    ]) {
      expect(compare(first, second).flatMap(c => c.formulas)).toEqual([]);
      expect(compare(second, first).flatMap(c => c.formulas)).toEqual([]);
    }
  });
}

it("does not place a repeated block id, a removed block or a replacement in another chapter", () => {
  const x = rich({ type: "formula", id: ID.formula, tex: "x" })[0]!;
  const y = rich({ type: "formula", id: ID.text, tex: "x" })[0]!;
  const h = block("h", "Rub", "heading");
  for (const [first, second] of [
    [[x, h, x], [h, x]], [[x, h], [h]], [[x, h], [h, y]], [[x, h], [x, h]],
  ] as const) {
    expect(compare([...first], [...second]).every(c => !c.places)).toBe(true);
  }
  expect(compare([x, h, y], [y, h, x]).map(c => c.formula)).toEqual([true, true]);
});
