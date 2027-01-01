import { expect, it } from "vitest";
import { distinctSources } from "./distinct-sources";

const id = (n: number) => `${n}${n}${n}${n}${n}${n}${n}${n}-1111-4111-8111-111111111111`;
const source = (n: number, more: Record<string, unknown>) => ({ id: id(n), type: "article", title: "Ogledni članak", year: 2024,
  authors: [{ kind: "person", family: "Primjer", given: "Ana" }], ...more });
const labels = (...sources: unknown[]) => distinctSources({ attrs: { sources } }, true).map((s) => s.label);

it("leaves a label that is already unique as it is", () => {
  expect(labels(source(1, { journal: "Prvi" }), source(2, { year: 2023, journal: "Drugi" }))).toEqual(["Primjer (2024)", "Primjer (2023)"]);
});

it("tells one author and year apart by journal and pages", () => {
  expect(labels(source(1, { journal: "Prvi", pages: "1–9" }), source(2, { journal: "Drugi" }), source(3, { year: 2023 })))
    .toEqual(["Primjer (2024), Prvi, str. 1–9", "Primjer (2024), Drugi", "Primjer (2023)"]);
});

it("numbers records that say the same", () => {
  expect(labels(source(1, {}), source(2, {}))).toEqual(["Primjer (2024), zapis 1", "Primjer (2024), zapis 2"]);
});

it("takes the title first where the label stands alone, and nothing where the row shows different titles", () => {
  const two = { attrs: { sources: [source(1, { journal: "Prvi" }), source(2, { title: "Drugi članak", journal: "Prvi" })] } };
  expect(distinctSources(two).map((s) => s.label)).toEqual(["Primjer (2024), Ogledni članak", "Primjer (2024), Drugi članak"]);
  expect(distinctSources(two, true).map((s) => s.label)).toEqual(["Primjer (2024)", "Primjer (2024)"]);
});
