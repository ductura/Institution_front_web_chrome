// @vitest-environment jsdom
// ED-POB-141: the buttons beside a chosen picture. Synthetic data only.
import { Editor } from "@tiptap/core";
import { Slice } from "@tiptap/pm/model";
import { NodeSelection } from "@tiptap/pm/state";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it } from "vitest";

import { createEditorExtensionsV5 } from "@/editor";

import { figurePictures, imageGroupsPlugin } from "../../../../../editor-core/src/editor/image-groups";
import { ImagePlacement } from "./ImagePlacement";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let editor: Editor | null = null;
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; editor?.destroy(); editor = null; document.body.innerHTML = ""; });

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const press = async (label: string) => {
  const button = [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === label);
  await act(async () => { button!.click(); });
};

it("joins two pictures, swaps them and takes the group apart", async () => {
  const place = document.createElement("div");
  const host = document.createElement("div");
  document.body.append(place, host);
  editor = new Editor({ element: place, extensions: createEditorExtensionsV5(), content: { type: "doc", content: [1, 2].map((n) => ({
    type: "image", attrs: { nodeId: id(n), attachmentId: id(n), attachmentSha256: "a".repeat(64), title: `Ogledna ${n}`, widthPercent: 100, align: "center", landscape: false },
  })) } });
  root = createRoot(host);
  await act(async () => { root?.render(createElement(ImagePlacement, { editor: editor!, version: 5 })); });
  await act(async () => { editor!.view.dispatch(editor!.state.tr.setSelection(NodeSelection.create(editor!.state.doc, 0))); });
  await press("Spoji sa sljedećom slikom");
  expect(figurePictures(editor.state.doc).map((p) => [p.figure, p.index])).toEqual([[1, 0], [1, 1]]);
  await press("Slika kasnije");
  expect(figurePictures(editor.state.doc).map((p) => p.node.attrs.title)).toEqual(["Ogledna 2", "Ogledna 1"]);
  await press("Razdvoji skupinu");
  expect(figurePictures(editor.state.doc).map((p) => p.figure)).toEqual([1, 2]);
});

it("changes the order when a picture is dragged onto another of its group, and the letters follow", async () => {
  const place = document.createElement("div");
  document.body.append(place);
  editor = new Editor({ element: place, extensions: createEditorExtensionsV5(), content: { type: "doc", content: [1, 2, 3].map((n) => ({
    type: "image", attrs: { nodeId: id(n), attachmentId: id(n), attachmentSha256: "a".repeat(64), title: `Ogledna ${n}`, widthPercent: 100, align: "center", landscape: false, group: { id: id(9), columns: 2 } },
  })) } });
  editor.registerPlugin(imageGroupsPlugin());
  const view = editor.view;
  const drop = (from: number, onto: number, moved = true) => {
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, figurePictures(view.state.doc)[from]!.pos)));
    const target = view.nodeDOM(figurePictures(view.state.doc)[onto]!.pos) as Node;
    const event = { target, preventDefault: () => {} } as unknown as DragEvent;
    return view.someProp("handleDrop", (handle) => handle(view, event, Slice.empty, moved)) ?? false;
  };
  const titles = () => figurePictures(view.state.doc).map((p) => [p.node.attrs.title, p.index]);
  expect(drop(2, 0)).toBe(true);
  expect(titles()).toEqual([["Ogledna 3", 0], ["Ogledna 1", 1], ["Ogledna 2", 2]]);
  expect(drop(0, 2)).toBe(true);
  expect(titles()).toEqual([["Ogledna 1", 0], ["Ogledna 2", 1], ["Ogledna 3", 2]]);
  expect(drop(0, 2, false)).toBe(false);
  editor.commands.undo();
  expect(titles()).toEqual([["Ogledna 3", 0], ["Ogledna 1", 1], ["Ogledna 2", 2]]);
});

it("OC-343: the right of use is chosen beside the picture", async () => {
  const place = document.createElement("div");
  const host = document.createElement("div");
  document.body.append(place, host);
  editor = new Editor({ element: place, extensions: createEditorExtensionsV5(), content: { type: "doc", content: [
    { type: "image", attrs: { nodeId: id(1), attachmentId: id(1), attachmentSha256: "a".repeat(64), title: "Ogledna", widthPercent: 100, align: "center", landscape: false } },
  ] } });
  root = createRoot(host);
  await act(async () => { root?.render(createElement(ImagePlacement, { editor: editor!, version: 5 })); });
  await act(async () => { editor!.view.dispatch(editor!.state.tr.setSelection(NodeSelection.create(editor!.state.doc, 0))); });
  const select = [...document.querySelectorAll("label")].find((l) => l.textContent?.startsWith("Pravo uporabe"))!.querySelector("select")!;
  await act(async () => { select.value = "licence"; select.dispatchEvent(new Event("change", { bubbles: true })); });
  expect(editor.state.doc.firstChild!.attrs.usageRight).toBe("licence");
});
