// @vitest-environment jsdom
// ED-POB-141: the buttons beside a chosen picture. Synthetic data only.
import { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it } from "vitest";

import { createEditorExtensionsV5 } from "@/editor";

import { figurePictures } from "../../../../../editor-core/src/editor/image-groups";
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
