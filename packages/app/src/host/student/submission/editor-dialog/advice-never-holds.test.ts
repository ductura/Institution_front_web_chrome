// ED-STUD-OBAVIJEST-OZNAKE (PRODUCT §5 rule 11): what only advises never holds the submission. Places left for
// later, the review's advice, a missing image description and a length outside the range are all warnings, one by
// one and together. Invented text only.
import { getSchema } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { createEditorExtensionsV5 } from "../../../../../../editor-core/src/editor/schema";
import { checkRows, editorChecksOf, verdictOf, type CheckInput, type EditorChecks } from "./model";

const work = { kind: "ready", documentId: "izmisljeni-dokument-1", revision: 2 } as CheckInput["work"];
const base: CheckInput = { online: true, work, timing: { kind: "open" }, stageUnavailable: false, editor: null };

const schema = getSchema(createEditorExtensionsV5());
const written = editorChecksOf(schema.node("doc", null, [
  schema.node("paragraph", null, [schema.text("Ogledna tvrdnja [?] i druga [izvor].")]),
  schema.node("image", { widthPercent: 100, align: "center", landscape: false, title: "Ogledna slika", alt: "" }),
]));
const advised: EditorChecks = { places: [], advice: [{ id: "izmisljeni-savjet", title: "Ogledni savjet", detail: "Ogledno objašnjenje." }] };

describe("advice in the submission window", () => {
  it.each<[string, Partial<CheckInput>]>([
    ["places left for later and a missing description", { editor: written }],
    ["the review's advice", { editor: advised }],
    ["a length outside the range", { length: { kind: "low", title: "Ogledni opseg", text: "Ogledna duljina." } }],
    ["all of them at once", {
      editor: { ...written, advice: advised.advice },
      length: { kind: "high", title: "Ogledni opseg", text: "Ogledna duljina." },
    }],
  ])("warns about %s and never blocks", (_, input) => {
    const { blocks, warns } = checkRows({ ...base, ...input });
    expect(warns.length).toBeGreaterThan(0);
    expect(warns.every((row) => row.severity === "warn")).toBe(true);
    expect(blocks).toEqual([]);
    expect(verdictOf(blocks, warns, false)).toBe("warnings");
  });

  it("reads the places from the written text", () => {
    expect(written.places).toHaveLength(2);
    expect(written.missingAlt?.count).toBe(1);
  });
});
