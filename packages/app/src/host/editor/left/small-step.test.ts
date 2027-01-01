import { getSchema } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { FIXTURE_V4 } from "../../../../../editor-core/src/document/document/fixture-v4";
import { NODE_ID_ATTRIBUTE } from "../../../../../editor-core/src/editor/interop";
import { canonicalToTiptapV4 } from "../../../../../editor-core/src/editor/interop-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { smallSteps } from "./small-step";
import { smallStepHr as t } from "./small-step.hr";

const schema = getSchema(createEditorExtensionsV4());
const whole = schema.nodeFromJSON(canonicalToTiptapV4(FIXTURE_V4));
const table = whole.content.content.find((node) => node.type.name === "table")!;
const heading = (id: string) => schema.nodes.heading!.create({ level: 1, [NODE_ID_ATTRIBUTE]: id }, schema.text(id));
const para = (text: string) => schema.nodes.paragraph!.create(null, schema.text(text));
const docOf = (...nodes: ReturnType<typeof para>[]) => schema.topNodeType.create(whole.attrs, nodes);
const input = { chapterId: "one", words: 10, holes: 0 };

describe("smallSteps", () => {
  it("asks first for sentences about a table of this chapter that no sentence points to", () => {
    const doc = docOf(heading("one"), para("Tekst."), table);
    const first = smallSteps(doc, input)[0]!;
    expect(first.text).toBe(t.figure.table("1"));
    expect(doc.nodeAt(first.pos!)?.type.name).toBe("table");
  });

  it("leaves out a table that is mentioned and a table of another chapter", () => {
    expect(smallSteps(docOf(heading("one"), para("Vidi tablicu 1."), table), input)).toEqual([{ text: t.more }]);
    expect(smallSteps(docOf(heading("one"), para("Tekst."), heading("two"), table), input)).toEqual([{ text: t.more }]);
  });

  it("orders the other steps and always has one", () => {
    const steps = smallSteps(docOf(heading("one")), { chapterId: "one", words: 0, holes: 2, task: "Provjeriti broj", questions: ["Što je uzorak?"] });
    expect(steps.map((step) => step.text)).toEqual([t.empty, t.hole, t.task("Provjeriti broj"), t.question("Što je uzorak?")]);
  });
});
