// @vitest-environment jsdom
// Which citations in the text are suggested for a pasted list: two authors, "et al." and "[1]", and what never is.
import { Editor } from "@tiptap/core";
import { expect, it } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";
import { previewList } from "./pasted-list";

const uuid = () => crypto.randomUUID();
const one = "Primjer, A. (2022). Ogledna knjiga. Grad: Nakladnik.";
const two = "Primjer, A. i Uzorak, B. (2023). Ogledni par. Grad: Nakladnik.";
const three = "Primjer, A., Uzorak, B., i Model, C. (2024). Ogledna trojka. Grad: Nakladnik.";

type Hit = { from: number; to: number; page?: string };
function found(list: string[], work: string) {
  return previewList(list.join("\n"), [], work, uuid)!.map((row) => {
    if (!("source" in row)) return null;
    const read = (hits: Hit[]) => hits.map((hit) => work.slice(hit.from, hit.to));
    return [...read(row.positions), ...read(row.numbered)];
  });
}

it("reads two authors and both ways of shortening three", () => {
  const work = "A (Primjer i Uzorak, 2023). B (Primjer and Uzorak, 2023). C (Primjer et al., 2024). D (Primjer i sur., 2024). E (Primjer et al, 2024).";
  expect(found([two, three], work)).toEqual([
    ["(Primjer i Uzorak, 2023)", "(Primjer and Uzorak, 2023)"],
    ["(Primjer et al., 2024)", "(Primjer i sur., 2024)", "(Primjer et al, 2024)"],
  ]);
});

it("never shortens a pair to et al.", () => {
  expect(found([two], "A (Primjer et al., 2023).")).toEqual([[]]);
});

it("suggests nothing for a year alone in parentheses", () => {
  expect(found([one, two], "Godine (2022) i (u 2023) ništa. Primjer je iz (2022.).")).toEqual([[], []]);
});

it("matches a number only with the number the list writes before an entry", () => {
  const work = "Prvo [1]. Drugo[1] ne. Zatim [2, str. 5] i [3: 7–9] i „[1]“.";
  expect(found([`[1] ${one}`, `2. ${two}`, `3) ${three}`], work)).toEqual([["[1]", "[1]"], ["[2, str. 5]"], ["[3: 7–9]"]]);
});

it("never counts the lines of a list that has no numbers, or a number written twice", () => {
  expect(found([one, two], "Vidi [1] i [2].")).toEqual([[], []]);
  expect(found([`[1] ${one}`, `[1] ${two}`], "Vidi [1].")).toEqual([[], []]);
});

it.each([
  "[1] Prva stavka popisa.",
  "Vrijednost x[1] u nizu.",
  "Matrica A [1][2] ovdje.",
  "Zbroj f(x) = [1] vrijedi.",
  "Vektor v + [1] dalje.",
  "Kao [1] = x u formuli.",
  "Poveznica [1](adresa) ovdje.",
  "Raspon [1–3] i nepoznati [7] i [1, 7].",
])("suggests nothing in %j", (work) => {
  expect(found([`[1] ${one}`], work)).toEqual([[]]);
});

it("only shows a group or a note in parentheses, and skips code, headings and the reference list", () => {
  const text = (value: string) => [{ type: "text", text: value }];
  const block = (type: string, value: string, attrs = {}) => ({ type, attrs: { nodeId: uuid(), ...attrs }, content: text(value) });
  const editor = new Editor({
    extensions: createEditorExtensionsV2(),
    content: { type: "doc", content: [
      block("heading", "Uvod [1]", { level: 1 }),
      block("paragraph", "Skupina [1, 2] i (vidi [1]) te [2]."),
      block("heading", "Literatura", { level: 1 }),
      block("paragraph", "Kao u [1] i dalje [2]."),
    ] },
  });
  const rows = previewList(`[1] ${one}\n[2] ${two}`, [], editor.state.doc, uuid)!;
  const shown = rows.map((row) => "source" in row
    ? row.numbered.map((hit) => [editor.state.doc.textBetween(hit.from, hit.to), hit.page !== undefined]) : null);
  expect(shown).toEqual([
    [["[1, 2]", false], ["[1]", false]],
    [["[1, 2]", false], ["[2]", true]],
  ]);
  editor.destroy();
});

it("finds the narrative form and a year without a comma", () => {
  const work = "Primjer (2022) piše. Primjer i Uzorak (2023: 9) dodaju, a Primjer et al. (2024) i Primjer i sur. (2024) potvrđuju (Primjer 2022) (Primjer et al. 2024).";
  expect(found([one, two, three], work)).toEqual([
    ["Primjer (2022)", "(Primjer 2022)"],
    ["Primjer i Uzorak (2023: 9)"],
    ["Primjer et al. (2024)", "Primjer i sur. (2024)", "(Primjer et al. 2024)"],
  ]);
});

it("only shows a narrative citation, so the name is never written twice", () => {
  const [row] = previewList(one, [], "Primjer (2022) piše.", uuid)!;
  expect(row && "source" in row && row.positions).toEqual([{ from: 0, to: 14 }]);
});

it.each([
  "Uzorak i Primjer (2022) pišu.",
  "Uzorak, Primjer (2022) i drugi.",
  "Primjerak (2022) nije autor.",
  "Model-Primjer (2022) je drugi.",
  "Riječ primjer (2022) nije ime.",
  "Primjer (2021) je druga godina.",
  "Primjer (u 2022) ništa, Primjer (2022 godine) isto.",
  "Primjer je (2022) daleko od imena.",
])("suggests no narrative citation in %j", (work) => {
  expect(found([one], work)).toEqual([[]]);
});
