// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";
import { createEditorExtensionsV5 } from "../../../../../../editor-core/src/editor/schema";
import { grayImagesOf, mergesInGray } from "./gray-check";
import { checkRows } from "./model";
import { imageViewPlugin } from "../../../editor/image/image-view";

type Colour = readonly [number, number, number, number?];
const picture = (...parts: readonly (readonly [Colour, number])[]) =>
  parts.flatMap(([[r, g, b, a = 255], n]) => Array.from({ length: n }, () => [r, g, b, a]).flat());

const red: Colour = [200, 40, 40];
const green: Colour = [30, 125, 30]; // about as light as the red
const navy: Colour = [10, 20, 90];
const white: Colour = [255, 255, 255];

describe("colours that merge in black and white", () => {
  it("catches a chart told apart only by hue", () => {
    expect(mergesInGray(picture([white, 800], [red, 100], [green, 100]))).toBe(true);
  });
  it("passes colours of different lightness, one colour and see-through paper", () => {
    expect(mergesInGray(picture([white, 800], [navy, 100], [red, 100]))).toBe(false);
    expect(mergesInGray(picture([white, 900], [red, 100]))).toBe(false);
    expect(mergesInGray(picture([[0, 0, 0, 0], 800], [navy, 200]))).toBe(false);
    expect(mergesInGray([])).toBe(false);
  });
  it("ignores a speck and leaves a photograph alone", () => {
    expect(mergesInGray(picture([white, 895], [red, 100], [green, 5]))).toBe(false);
    const photo = Array.from({ length: 1000 }, (_, i) => [(i * 37) % 256, (i * 91) % 256, (i * 53) % 256, 255]).flat();
    expect(mergesInGray(photo)).toBe(false);
  });
});

describe("the pictures of the work", () => {
  let editor: Editor | undefined;
  afterEach(() => editor?.destroy());
  const open = () => {
    const image = { type: "image", attrs: { title: "Graf", alt: "Dva niza", source: "Izrada autora", widthPercent: 100, align: "center", landscape: false } };
    editor = new Editor({ extensions: createEditorExtensionsV5(), content: { type: "doc", content: [image, image] } });
    editor.registerPlugin(imageViewPlugin(() => undefined));
    return editor;
  };

  it("counts them and leads to the first; an unreadable picture is skipped", () => {
    const work = open();
    expect(work.view.dom.querySelectorAll("canvas")).toHaveLength(2);
    const merged = picture([white, 80], [red, 10], [green, 10]);
    const gray = grayImagesOf(work, () => merged);
    expect(gray).toEqual({ count: 2, pos: 0 });
    expect(grayImagesOf(work, () => null)).toBeNull();
    const { warns, blocks } = checkRows({
      online: true, stageUnavailable: false, timing: { kind: "open" },
      work: { kind: "ready", documentId: "rad", revision: 1, nodes: [] },
      editor: { places: [], advice: [], grayImages: gray! },
    });
    expect(warns.find((row) => row.id === "image-gray")).toMatchObject({ severity: "warn", go: { kind: "pos", pos: 0 } });
    expect(blocks.some((row) => row.id === "image-gray")).toBe(false);
  });
});
