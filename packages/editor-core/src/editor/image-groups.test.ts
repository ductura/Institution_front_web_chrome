// @vitest-environment jsdom
// ED-POB-141: pictures as one figure. Synthetic data only.
import { Editor } from "@tiptap/core";
import { afterEach, expect, it } from "vitest";

import { crossReferenceTargets } from "./cross-references";
import { figurePictures, imageGroupsPlugin, joinNextImage, moveInGroup, setImageGroup, ungroupImages } from "./image-groups";
import { createEditorExtensionsV5 } from "./schema";

let editor: Editor;
afterEach(() => editor.destroy());

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const GROUP = id(9);
const open = () => {
  const element = document.body.appendChild(document.createElement("div"));
  editor = new Editor({ element, extensions: createEditorExtensionsV5(), content: { type: "doc", content: [1, 2, 3, 4].map((n) => ({
    type: "image", attrs: { nodeId: id(n), attachmentId: id(n), attachmentSha256: "a".repeat(64), title: `Ogledna ${n}`, widthPercent: 100, align: "center", landscape: false },
  })) } });
  editor.registerPlugin(imageGroupsPlugin());
};
const at = (n: number) => figurePictures(editor.state.doc)[n]!.pos;
const titles = () => figurePictures(editor.state.doc).map((p) => [p.figure, p.index, p.node.attrs.title]);
const join = (n: number) => editor.view.dispatch(joinNextImage(editor.state, at(n), () => GROUP)!);

it("three pictures are one figure, and the next keeps the following number", () => {
  open();
  join(0);
  join(0);
  expect(titles().map(([figure, index]) => [figure, index])).toEqual([[1, 0], [1, 1], [1, 2], [2, 0]]);
  expect(editor.view.dom.querySelectorAll("[data-group-letter]")).toHaveLength(3);
  // Dragging a picture moves its block, and the letters follow the order.
  expect(editor.schema.nodes.image!.spec.draggable).toBe(true);
  expect(editor.view.dom.querySelector("[data-group-caption]")!.textContent).toBe("Slika 1.");
  expect(crossReferenceTargets(editor.state.doc).filter((t) => t.group === "figures").map((t) => t.text)).toEqual(["Slika 1", "Slika 2"]);
});

it("keeps the title and columns on the group, and the letters follow a new order", () => {
  open();
  join(0);
  editor.view.dispatch(setImageGroup(editor.state, at(1), { columns: 3, title: " Usporedba " })!);
  expect(figurePictures(editor.state.doc)[0]!.group).toEqual({ id: GROUP, columns: 3, title: "Usporedba" });
  const moved = moveInGroup(editor.state, at(0), 1)!;
  editor.view.dispatch(moved.tr);
  expect(titles().slice(0, 2)).toEqual([[1, 0, "Ogledna 2"], [1, 1, "Ogledna 1"]]);
  expect(moved.pos).toBe(at(1));
  expect(moveInGroup(editor.state, at(1), 1)).toBeNull();
  editor.view.dispatch(ungroupImages(editor.state, at(0))!);
  expect(editor.view.dom.querySelector("[data-group-caption]")).toBeNull();
});
