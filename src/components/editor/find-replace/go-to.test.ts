// ED-POB-134: "Idi na" reads the numbers drawn on the sheet. Synthetic text only.
import { getSchema } from "@tiptap/core";
import { EditorState } from "@tiptap/pm/state";
import { expect, it } from "vitest";

import { createEditorExtensionsV3 } from "../../../../packages/editor-core/src/editor/schema";
import { PAGED_KEY, pagedPlugin } from "../../../../packages/app/src/host/editor/paged/paged-plugin";
import { goToPlaces, placeAt } from "./go-to";

const doc = getSchema(createEditorExtensionsV3()).nodeFromJSON({ type: "doc", content: ["Prvi", "Drugi", "Treći"].map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })) });

it("offers pages only when they are drawn, by the number printed at their foot", () => {
  const state = EditorState.create({ doc, plugins: [pagedPlugin()] });
  expect(goToPlaces(state).page).toEqual([]);
  const drawn = (labels?: (string | number | null)[]) => goToPlaces(state.apply(state.tr.setMeta(PAGED_KEY, { breaks: [{ pos: 6, page: 2 }, { pos: 13, page: 3 }], pages: 3, align: "center", labels }))).page;
  expect(drawn()).toEqual([{ number: "1", pos: 0 }, { number: "2", pos: 6 }, { number: "3", pos: 13 }]);
  // The first page has no printed number; the numbering starts after it.
  expect(drawn([null, "IV", 1])).toEqual([{ number: "IV", pos: 6 }, { number: "1", pos: 13 }]);
});

it("reads a number as it is written in the text", () => {
  const places = [{ number: "2.1", pos: 4 }, { number: "IV", pos: 9 }];
  expect(placeAt(places, " 2.1. ")?.pos).toBe(4);
  expect(placeAt(places, "(iv)")?.pos).toBe(9);
  expect(placeAt(places, "2")).toBeNull();
});
