// @vitest-environment jsdom
// SL-1: the dialog's three states, the dialog and the "Rad" row without the server's numbers, and the 200th picture.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { AttachmentUsage } from "../../../../../../src/client/work-attachments";
import type { ImageIO } from "../../../../../../src/components/editor/rich/table-image/image-downscale";
import { ImageDialog, type SpaceSource } from "./ImageDialog";
import { ImagesRow } from "./ImagesRow";
import { imageHostHr } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

const MB = 1024 * 1024;
const usage = (usedBytes: number, count = 3): AttachmentUsage => ({ usedBytes, count, maxBytes: 100 * MB, maxCount: 200 });
// A png of 2000 × 1500 by its header, 300 KB; drawn smaller it weighs by its width.
const png = () => {
  const bytes = new Uint8Array(300 * 1024);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 7, 208, 0, 0, 5, 220]);
  return new File([bytes], "a.png", { type: "image/png" });
};
const io: ImageIO = {
  decode: async () => ({
    width: 2000, height: 1500, close: () => {},
    render: (width) => ({ hasAlpha: () => false, isGraphic: () => false, encode: async () => new Blob([new Uint8Array(width * 60)]) }),
  }),
};

let root: Root | null = null;
let mount: HTMLDivElement | null = null;
afterEach(() => { act(() => root?.unmount()); mount?.remove(); root = null; mount = null; });
async function show(node: Parameters<Root["render"]>[0]) {
  mount = document.createElement("div");
  document.body.append(mount);
  root = createRoot(mount);
  await act(async () => { root!.render(node); });
}
const meter = () => document.querySelector('[role="meter"]');
const state = () => document.querySelector("[data-image-space]")?.getAttribute("data-image-space");
const button = (name: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === name);

async function dialog(read: () => Promise<AttachmentUsage | null>) {
  const onInsert = vi.fn();
  const space: SpaceSource = { read, held: () => new Set(), io };
  await show(createElement(ImageDialog, { file: png(), space, onInsert, onClose: () => {} }));
  return onInsert;
}
const loaded = () => vi.waitFor(async () => { await act(async () => { await new Promise((done) => setTimeout(done, 0)); }); expect(meter()).not.toBeNull(); });

describe("„Umetni sliku” with the room for pictures (SL-1)", () => {
  it("room: the number, a meter with the same words and the size the picture adds", async () => {
    const onInsert = await dialog(async () => usage(11.4 * MB));
    await loaded();
    expect(state()).toBe("room");
    expect(meter()!.getAttribute("aria-valuetext")).toBe("12 od 100 MB");
    expect(document.body.textContent).toContain("Ova slika dodaje 0,2 MB.");
    await act(async () => { button(imageHostHr.insertLabel)!.click(); });
    expect(onInsert.mock.calls[0]![1]).toMatchObject({ type: "image/jpeg" });
  });

  it("near: says how many more such pictures fit", async () => {
    await dialog(async () => usage(94 * MB));
    await loaded();
    expect(state()).toBe("near");
    expect(document.body.textContent).toMatch(/Ostaje mjesta za još otprilike \d+ ovak/);
  });

  it("full: sends the smaller version by „Umetni manju”", async () => {
    const onInsert = await dialog(async () => usage(100 * MB - 80 * 1024));
    await loaded();
    expect(state()).toBe("full");
    await act(async () => { button(imageHostHr.insertSmaller)!.click(); });
    expect(onInsert.mock.calls[0]![1].bytes.length).toBeLessThanOrEqual(80 * 1024);
  });

  it("with 200 pictures the button is off and nothing is inserted", async () => {
    const onInsert = await dialog(async () => usage(MB, 200));
    await loaded();
    expect(button(imageHostHr.insertLabel)!.disabled).toBe(true);
    await act(async () => { document.querySelector("input")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    expect(onInsert).not.toHaveBeenCalled();
  });

  it("without the server's route there is no counter and inserting works as before", async () => {
    const onInsert = await dialog(async () => null);
    expect(meter()).toBeNull();
    expect(document.body.textContent).not.toContain(imageHostHr.space.title);
    await act(async () => { button(imageHostHr.insertLabel)!.click(); });
    expect(onInsert.mock.calls[0]).toEqual([""]);
  });
});

describe("„Slike u radu” in the „Rad” tab (SL-1)", () => {
  const row = (meta: string, onClick: () => void) => createElement("button", { type: "button", "data-row": "", onClick }, meta);
  const show200 = (read: () => Promise<AttachmentUsage | null>) => show(createElement(ImagesRow, { assignmentId: "w", row, read }));

  it("shows the taken room and count, and opens the same meter", async () => {
    const read = async () => usage(11.4 * MB, 31);
    await show200(read);
    const line = document.querySelector<HTMLButtonElement>("[data-row]")!;
    expect(line.textContent).toBe("12 od 100 MB, 31 od 200 slika");
    await act(async () => { line.click(); });
    expect(meter()!.getAttribute("aria-valuetext")).toBe("12 od 100 MB");
  });

  it("is not there without the numbers", async () => {
    await show200(async () => null);
    expect(document.querySelector("[data-row]")).toBeNull();
  });
});
