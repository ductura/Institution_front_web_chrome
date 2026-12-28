// The teacher reads the same formula numbers as the student's sheet draws.
import { getSchema } from "@tiptap/core";
import { EditorState } from "@tiptap/pm/state";
import type { DecorationSet } from "@tiptap/pm/view";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { FIXTURE_V4, nid } from "../../../../../../editor-core/src/document/document/fixture-v4";
import type { CanonicalDocumentV4, DocumentNodeV4 } from "../../../../../../editor-core/src/document/document/schema";
import { canonicalToTiptapV4 } from "../../../../../../editor-core/src/editor/interop-v4";
import { createEditorExtensionsV4 } from "../../../../../../editor-core/src/editor/schema";
import { formulaViewPlugin } from "../../../editor/formula/formula-view";
import V4Blocks from "./V4Blocks";

const formula = (n: number, tex: string) =>
  ({ type: "formula", id: nid(`cccccccc-cccc-4ccc-8ccc-00000000000${n}`), tex }) as DocumentNodeV4;

// The fixture already has one block formula and one inline formula; two more blocks, one of them refused by KaTeX.
const work: CanonicalDocumentV4 = {
  ...FIXTURE_V4, nodes: [formula(1, "a+b"), ...FIXTURE_V4.nodes, formula(2, "\\frac{")],
};

function studentNumbers(document: CanonicalDocumentV4): string[] {
  const doc = getSchema(createEditorExtensionsV4()).nodeFromJSON(canonicalToTiptapV4(document));
  const plugin = formulaViewPlugin(() => {}, () => false);
  const set = plugin.props.decorations!.call(plugin, EditorState.create({ doc })) as DecorationSet;
  return set.find().sort((a, b) => a.from - b.from)
    .map((d) => (d as unknown as { type: { attrs: Record<string, string> } }).type.attrs["data-number"]!);
}

it("numbers block formulas as the student's sheet does, and no inline formula", () => {
  const out = renderToStaticMarkup(createElement(V4Blocks, { document: work }));
  const shown = [...out.matchAll(/data-number="([^"]*)"/g)].map((m) => m[1]);
  expect(shown).toEqual(studentNumbers(work));
  expect(shown).toEqual(["(1)", "(2)", "(3)"]);
  expect(out).toContain('data-atom="inlineFormula"');
});
