// @vitest-environment jsdom
// ED-POB-141: pictures as one figure. Synthetic data only.
import { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { afterEach, expect, it } from "vitest";

import { crossReferenceTargets } from "./cross-references";
import { createNodeIdentityPlugin } from "./identity";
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
  if (!editor.state.plugins.some((plugin) => (plugin as { key?: string }).key?.startsWith("nodeIdentity"))) editor.registerPlugin(createNodeIdentityPlugin());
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
  expect(crossReferenceTargets(editor.state.doc).filter((t) => t.group === "figures").filter((t) => t.inPicker).map((t) => t.text)).toEqual(["Slika 1", "Slika 2"]);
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

it("keeps every picture's id through join, columns, swap and split, and after undo", () => {
  open();
  const ids = () => figurePictures(editor.state.doc).map((p) => p.node.attrs.nodeId);
  const titled = () => figurePictures(editor.state.doc).map((p) => [p.node.attrs.title, p.node.attrs.nodeId]);
  const own = [1, 2, 3, 4].map((n) => [`Ogledna ${n}`, id(n)]).sort();
  const actions = [
    () => joinNextImage(editor.state, at(0), () => GROUP)!,
    () => setImageGroup(editor.state, at(0), { columns: 3 })!,
    () => moveInGroup(editor.state, at(0), 1)!.tr,
    () => ungroupImages(editor.state, at(0))!,
  ];
  for (const action of actions) {
    editor.view.dispatch(closeHistory(action()));
    expect(titled().sort()).toEqual(own);
  }
  expect(ids()).toEqual([id(2), id(1), id(3), id(4)]);
  for (let i = 0; i < actions.length; i += 1) {
    expect(editor.commands.undo()).toBe(true);
    expect(titled().sort()).toEqual(own);
  }
  expect(ids()).toEqual([id(1), id(2), id(3), id(4)]);
});

it("keeps the first and the second picture of a figure as targets, and offers only the first", () => {
  open();
  join(0);
  const figures = crossReferenceTargets(editor.state.doc).filter((t) => t.group === "figures");
  expect(figures.map((t) => [t.id, t.text, t.inPicker])).toEqual([
    [id(1), "Slika 1", true], [id(2), "Slika 1", false], [id(3), "Slika 2", true], [id(4), "Slika 3", true],
  ]);
});
