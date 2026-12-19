// @vitest-environment jsdom
// F4-PM2-R05: Slika u studentskom editoru. Samo v4 rad nudi odabir slike; uspješan prijenos umeće čvor s id-em priloga,
// odbijanje i mrežna greška javljaju poruku u role="alert" i ne mijenjaju dokument, a slika se prikazuje kroz readAttachment.
import { Editor, type JSONContent } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV3, createEditorExtensionsV4, createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { sha256Hex } from "../../../../../../src/components/editor/rich/table-image/attachment";
import { ImageHostApi, useImageHost, type ImageApi } from "./ImageHost";
import { imageHostHr } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const rects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} });
Range.prototype.getClientRects = rects as never;
Range.prototype.getBoundingClientRect = (() => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 })) as never;
Element.prototype.getClientRects = rects as never;

const ASSIGNMENT = "11111111-1111-4111-8111-111111111111";
const ATT = "33333333-3333-4333-8333-333333333333";
const BYTES = Uint8Array.from([137, 80, 78, 71, 1, 2, 3]);
const empty = { type: "doc", content: [{ type: "paragraph" }] } as JSONContent;

let editor: Editor | null = null;
let root: Root | null = null;
let mount: HTMLDivElement | null = null;
afterEach(() => { act(() => root?.unmount()); mount?.remove(); editor?.destroy(); editor = null; root = null; mount = null; vi.restoreAllMocks(); });

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

type Answers = { post?: unknown; get?: unknown; throwOn?: "post" | "get" };
function fakeApi(answers: Answers) {
  const calls: { id: string; input: { params: Record<string, string> } }[] = [];
  const api = (async (id: string, input: { params: Record<string, string> }) => {
    calls.push({ id, input });
    if (answers.throwOn === (id.endsWith("post") ? "post" : "get")) throw new Error("offline");
    return id === "work.attachments.post" ? answers.post : answers.get;
  }) as unknown as ImageApi;
  return { api, calls };
}
const stored = async () => ({ ok: true, status: 201, body: { attachmentId: ATT, attachmentSha256: await sha256Hex(BYTES), mediaType: "image/png" } });
const readable = async () => ({ ok: true, status: 200, body: { attachmentId: ATT, imageBase64: b64(BYTES), mediaType: "image/png", attachmentSha256: await sha256Hex(BYTES), pixelWidth: 2, pixelHeight: 2 } });

async function render(version: 3 | 4 | 5, api: ImageApi, assignmentId: string | null = ASSIGNMENT, content: JSONContent = empty) {
  const element = document.createElement("div");
  document.body.append(element);
  editor = new Editor(version >= 4
    ? { element, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: version === 5 ? createEditorExtensionsV5() : createEditorExtensionsV4(), content }
    : { element, extensions: createEditorExtensionsV3(), content });
  let latest!: ImageHostApi;
  const Harness = () => { latest = useImageHost(editor, version, assignmentId, () => api); return createElement("div", null, latest.ui); };
  mount = document.createElement("div");
  document.body.append(mount);
  root = createRoot(mount);
  await act(async () => { root!.render(createElement(Harness)); });
  return { api: () => latest, element };
}
const pick = async (file: File) => {
  const input = document.querySelector<HTMLInputElement>("[data-image-picker]")!;
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
};
const typeInto = async (input: HTMLInputElement, value: string) => {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => { set.call(input, value); input.dispatchEvent(new Event("input", { bubbles: true })); });
};
const dialogInputs = () => [...document.querySelectorAll<HTMLInputElement>("dialog input[type=text]")];
const insertFromDialog = async () => {
  const button = [...document.querySelectorAll<HTMLButtonElement>("dialog button")].find((b) => b.textContent === imageHostHr.insertLabel)!;
  await act(async () => { button.click(); });
};
const pickAndInsert = async (file: File) => { await pick(file); await insertFromDialog(); };
const png = () => new File([BYTES], "a.png", { type: "image/png" });
const message = () => document.querySelector("[data-image-message]")!;
const imageNodes = () => (editor!.getJSON().content ?? []).filter((n) => n.type === "image");

describe("useImageHost", () => {
  it("offers Slika only for a v4 work that is open and editable", async () => {
    const { api } = fakeApi({});
    expect((await render(4, api)).api().availability.enabled).toBe(true);
    act(() => root?.unmount()); mount?.remove(); editor?.destroy();
    const v3 = await render(3, api);
    expect(v3.api().availability).toEqual({ enabled: false, reason: imageHostHr.disabledSchema });
    expect(v3.api().open()).toBe(false);
    act(() => root?.unmount()); mount?.remove(); editor?.destroy();
    expect((await render(4, api, null)).api().availability).toEqual({ enabled: false, reason: imageHostHr.disabledNoWork });
  });

  it("opens a keyboard-reachable file picker that accepts png and jpeg", async () => {
    const { api } = fakeApi({});
    const view = await render(4, api);
    const input = document.querySelector<HTMLInputElement>("[data-image-picker]")!;
    expect(input.accept).toBe("image/png,image/jpeg");
    expect(input.getAttribute("aria-label")).toBe(imageHostHr.pickerLabel);
    const click = vi.spyOn(input, "click");
    expect(view.api().open()).toBe(true);
    expect(click).toHaveBeenCalledOnce();
  });

  it("uploads through work.attachments.post and inserts a node with the attachment id and sha256", async () => {
    const { api, calls } = fakeApi({ post: await stored(), get: await readable() });
    await render(4, api);
    await pick(png());
    expect(document.querySelector("dialog")?.textContent).toContain(imageHostHr.dialogTitle);
    expect(dialogInputs()).toHaveLength(1); // a v4 image has no alternative text field: only the caption is offered
    expect(calls).toHaveLength(0);
    await insertFromDialog();
    expect(calls[0]).toMatchObject({ id: "work.attachments.post", input: { params: { assignmentId: ASSIGNMENT } } });
    expect(imageNodes()).toHaveLength(1);
    expect(imageNodes()[0]!.attrs).toMatchObject({ attachmentId: ATT, attachmentSha256: await sha256Hex(BYTES) });
    expect(message().textContent).toBe(imageHostHr.uploaded);
    expect(message().getAttribute("role")).toBe("status");
  });

  it("a v5 work gets the caption and the alternative text from the dialog; cancelling uploads nothing", async () => {
    const { api, calls } = fakeApi({ post: await stored(), get: await readable() });
    await render(5, api);
    await pick(png());
    expect(dialogInputs()).toHaveLength(2);
    const cancel = [...document.querySelectorAll<HTMLButtonElement>("dialog button")].find((b) => b.textContent === imageHostHr.cancel)!;
    await act(async () => { cancel.click(); });
    expect(calls).toHaveLength(0);
    expect(document.querySelector("dialog")).toBeNull();
    await pick(png());
    await typeInto(dialogInputs()[0]!, "Kompost, vlastita fotografija");
    await typeInto(dialogInputs()[1]!, "Hrpa komposta u vrtu");
    await insertFromDialog();
    expect(imageNodes()[0]!.attrs).toMatchObject({ attachmentId: ATT, title: "Kompost, vlastita fotografija", alt: "Hrpa komposta u vrtu" });
  });

  it("shows the size and type refusals as alerts and inserts nothing", async () => {
    const big = fakeApi({ post: { ok: false, status: 413, code: "body_too_large" } });
    await render(4, big.api);
    await pickAndInsert(png());
    expect(imageNodes()).toHaveLength(0);
    expect(message().textContent).toBe("Slika je veća od 5 MB.");
    expect(message().getAttribute("role")).toBe("alert");
    await pick(new File([BYTES], "a.gif", { type: "image/gif" }));
    expect(message().textContent).toBe("Odaberi PNG, JPEG ili WebP sliku do 12 MB.");
    expect(big.calls).toHaveLength(1);
  });

  it("handles a network error with the send message and no node", async () => {
    const { api } = fakeApi({ throwOn: "post" });
    await render(4, api);
    await pickAndInsert(png());
    expect(imageNodes()).toHaveLength(0);
    expect(message().textContent).toBe("Slika se nije mogla učitati. Pokušajte ponovno.");
    expect(message().getAttribute("role")).toBe("alert");
  });

  it("displays an image from the bytes of readAttachment, and says so when they are not there", async () => {
    const sha = await sha256Hex(BYTES);
    const content = { type: "doc", content: [{ type: "image", attrs: { attachmentId: ATT, attachmentSha256: sha, widthPercent: 60, align: "center", landscape: false, title: "Kompostište" } }, { type: "paragraph" }] } as JSONContent;
    const ok = fakeApi({ get: await readable() });
    const draws: number[] = [];
    (globalThis as { createImageBitmap?: unknown }).createImageBitmap = async () => ({ width: 7, height: 3, close() {} });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: () => { draws.push(1); } } as never);
    const view = await render(4, ok.api, ASSIGNMENT, content);
    await act(async () => { await Promise.resolve(); });
    expect(ok.calls.map((c) => c.id)).toEqual(["work.attachments.get"]);
    expect(ok.calls[0]!.input.params.attachmentId).toBe(ATT);
    const img = view.element.querySelector("figure[data-image] canvas")!;
    expect(draws).toHaveLength(1);
    expect(img.hasAttribute("hidden")).toBe(false);
    expect([img.getAttribute("role"), img.getAttribute("aria-label")]).toEqual(["img", "Kompostište"]);
    expect(view.element.querySelector("figcaption")!.textContent).toBe("Kompostište");
    expect(view.element.querySelector("figure[data-image]")!.firstElementChild!.contains(img)).toBe(true);
    act(() => root?.unmount()); mount?.remove(); editor?.destroy();
    const gone = fakeApi({ get: { ok: false, status: 404, code: "not_found" } });
    const view2 = await render(4, gone.api, ASSIGNMENT, content);
    await act(async () => { await Promise.resolve(); });
    expect(view2.element.querySelector("figure[data-image] canvas")!.hasAttribute("hidden")).toBe(true);
    expect(view2.element.querySelector("[data-image-status]")!.textContent).toBe(imageHostHr.notFound);
    expect(view2.element.querySelector("[data-image-status]")!.getAttribute("role")).toBe("alert");
  });

  it("shows the resize handle of an image drawn read-only once writing opens", async () => {
    const content = { type: "doc", content: [{ type: "image", attrs: { attachmentId: "", attachmentSha256: "", widthPercent: 60, align: "center", landscape: false, title: "" } }, { type: "paragraph" }] } as JSONContent;
    const view = await render(4, fakeApi({}).api, ASSIGNMENT, content);
    const handle = () => view.element.querySelector<HTMLElement>("[data-image-resize]")!;
    act(() => { editor!.setEditable(false, false); });
    expect(handle().hidden).toBe(true);
    act(() => { editor!.setEditable(true, false); });
    expect(handle().hidden).toBe(false);
  });

  it("stores the width it shows when the editor is zoomed (ED-TECNA-LJESTVICA)", async () => {
    const content = { type: "doc", content: [{ type: "image", attrs: { attachmentId: "", attachmentSha256: "", widthPercent: 30, align: "center", landscape: false, title: "" } }, { type: "paragraph" }] } as JSONContent;
    const view = await render(4, fakeApi({}).api, ASSIGNMENT, content);
    const figure = view.element.querySelector<HTMLElement>("figure[data-image]")!;
    const handle = view.element.querySelector<HTMLElement>("[data-image-resize]")!;
    // At zoom 2 the box is 600 screen px wide, 300 CSS px of a 1000 CSS px figure; the pointer moves 100 screen px.
    Object.defineProperty(figure, "currentCSSZoom", { configurable: true, value: 2 });
    Object.defineProperty(figure, "clientWidth", { configurable: true, value: 1000 });
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 600 } as DOMRect);
    const fire = (type: string, clientX: number) => act(() => { handle.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX, button: 0 })); });
    fire("pointerdown", 500);
    fire("pointermove", 600);
    fire("pointerup", 600);
    // A centred picture grows on both sides: (300 + 2 * 50) / 1000 = 40 %, not the 80 % the unzoomed sums would give.
    expect(editor!.getJSON().content![0]!.attrs!.widthPercent).toBe(40);
  });
});
