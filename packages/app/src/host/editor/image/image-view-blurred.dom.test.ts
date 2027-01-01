// @vitest-environment jsdom
// The picture in the editor's sheet: other bytes than the recorded ones are drawn only as the author's blurred copy.
import { Editor } from "@tiptap/core";
import { afterEach, expect, it, vi } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { imageViewPlugin } from "./image-view";

/** A 1 × 1 PNG header is enough: the size is read from it and the decoder is stubbed. */
const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]);
let editor: Editor;
afterEach(() => { editor?.destroy(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

async function drawn(extra: { blurred?: true }): Promise<boolean> {
  vi.stubGlobal("createImageBitmap", async () => ({ width: 1, height: 1, close: () => {} }));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: () => {}, clearRect: () => {} } as never);
  editor = new Editor({
    element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV5(),
    content: { type: "doc", content: [
      { type: "image", attrs: { nodeId: "00000000-0000-4000-8000-000000000002", attachmentId: "prilog", attachmentSha256: "a".repeat(64), landscape: false, widthPercent: 60, align: "center" } },
      { type: "paragraph" },
    ] },
  });
  const load = vi.fn(async () => ({ kind: "ready" as const, bytes: PNG, mediaType: "image/png" as const, sha256: "b".repeat(64), pixelWidth: 1, pixelHeight: 1, ...extra }));
  editor.registerPlugin(imageViewPlugin(() => load));
  const picture = () => editor.view.dom.querySelector<HTMLCanvasElement>("canvas[role=img]")!;
  const status = () => picture().parentElement!.closest("figure")!.querySelector<HTMLElement>("[role=status], [role=alert]");
  await vi.waitFor(() => expect(load).toHaveBeenCalled());
  await vi.waitFor(() => expect(status()?.textContent ?? "").not.toMatch(/učitav/i));
  // A picture that is not drawn must say so, not merely still be loading.
  if (picture().hidden) expect(status()?.textContent ?? "").toMatch(/ne može prikazati/i);
  return !picture().hidden;
}

it("draws the blurred copy", async () => {
  expect(await drawn({ blurred: true })).toBe(true);
});

it("does not draw other bytes that are not said to be a blurred copy", async () => {
  expect(await drawn({})).toBe(false);
});
