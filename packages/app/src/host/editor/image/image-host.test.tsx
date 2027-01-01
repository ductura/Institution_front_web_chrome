// @vitest-environment jsdom
// F4-PM2-R05: Slika u studentskom editoru. Samo v4 rad nudi odabir slike; uspješan prijenos umeće čvor s id-em priloga,
// odbijanje i mrežna greška javljaju poruku u role="alert" i ne mijenjaju dokument, a slika se prikazuje kroz readAttachment.
import { Editor, type JSONContent } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { StepMap } from "@tiptap/pm/transform";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { tiptapToCanonicalV5 } from "../../../../../editor-core/src/editor/interop-v4";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV3, createEditorExtensionsV4, createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { readAttachment } from "../../../../../../src/client/work-attachments";
import { buildLatexPackage } from "../stem/latex-export-menu";
import { MAX_IMAGE_BYTES, MAX_PICKED_IMAGE_BYTES, sha256Hex } from "../../../../../../src/components/editor/rich/table-image/attachment";
import { tableImageMessages } from "../../../../../../src/components/editor/rich/table-image/messages.hr";
import { ImageHostApi, useImageHost, type ImageApi } from "./ImageHost";
import { imageHostHr } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const rects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} });
Range.prototype.getClientRects = rects as never;
Range.prototype.getBoundingClientRect = (() => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 })) as never;
Element.prototype.getClientRects = rects as never;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

const ASSIGNMENT = "11111111-1111-4111-8111-111111111111";
const ATT = "33333333-3333-4333-8333-333333333333";
const BYTES = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 2, 0, 0, 0, 2]);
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
    // SL-1: the usage route is not in the contract yet, so the real client refuses it without a request.
    if (id === "work.attachments-usage.get") return { ok: false };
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
  const listeners = vi.spyOn(editor.view.dom, "addEventListener");
  let latest!: ImageHostApi;
  const Harness = () => { latest = useImageHost(editor, version, assignmentId, () => api); return createElement("div", null, latest.ui); };
  mount = document.createElement("div");
  document.body.append(mount);
  root = createRoot(mount);
  await act(async () => { root!.render(createElement(Harness)); });
  const paste = async (files: File[], data: Record<string, string> = {}, trusted = true) => {
    const listener = listeners.mock.calls.find(([type, , capture]) => type === "paste" && capture === true)![1] as EventListener;
    const preventDefault = vi.fn();
    await act(async () => listener({ type: "paste", target: editor!.view.dom, isTrusted: trusted, preventDefault,
      stopImmediatePropagation: vi.fn(), clipboardData: { files, getData: (type: string) => data[type] ?? "" } } as unknown as Event));
    return preventDefault;
  };
  const switchWork = async () => {
    assignmentId = ATT;
    await act(async () => root!.render(createElement(Harness)));
  };
  return { api: () => latest, element, paste, switchWork };
}
/** Waits until no upload is running: the picked file's hash is counted off the test's own turn. */
const settled = () => vi.waitFor(async () => {
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  expect(message()?.textContent).not.toBe(imageHostHr.uploading);
});
const pick = async (file: File) => {
  const input = document.querySelector<HTMLInputElement>("[data-image-picker]")!;
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await settled();
};

const typeInto = async (input: HTMLInputElement, value: string) => {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => { set.call(input, value); input.dispatchEvent(new Event("input", { bubbles: true })); });
};
const dialogInputs = () => [...document.querySelectorAll<HTMLInputElement>("dialog input[type=text]")];
const insertFromDialog = async () => {
  const button = [...document.querySelectorAll<HTMLButtonElement>("dialog button")].find((b) => b.textContent === imageHostHr.insertLabel)!;
  await act(async () => { button.click(); });
  await settled();
};
const pickAndInsert = async (file: File) => { await pick(file); await insertFromDialog(); };
function refuseDocumentEdits() {
  const refused = vi.fn();
  editor!.registerPlugin(new Plugin({
    filterTransaction(tr) {
      if (!tr.docChanged) return true;
      refused();
      return false;
    },
  }));
  return refused;
}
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

  it("opens a keyboard-reachable file picker that accepts png, jpeg and webp", async () => {
    const { api } = fakeApi({});
    const view = await render(4, api);
    const input = document.querySelector<HTMLInputElement>("[data-image-picker]")!;
    expect(input.accept).toBe("image/png,image/jpeg,image/webp");
    expect(input.getAttribute("aria-label")).toBe(imageHostHr.pickerLabel);
    expect(imageHostHr.pickerLabel).toContain(`${MAX_PICKED_IMAGE_BYTES / 1024 ** 2} MiB`);
    const click = vi.spyOn(input, "click");
    expect(view.api().open()).toBe(true);
    expect(click).toHaveBeenCalledOnce();
  });

  it("uploads through work.attachments.post and inserts a node with the attachment id and sha256", async () => {
    const { api, calls } = fakeApi({ post: await stored(), get: await readable() });
    await render(4, api);
    await pick(png());
    expect(document.querySelector("dialog")?.textContent).toContain(imageHostHr.dialogTitle);
    expect(dialogInputs()).toHaveLength(1); // only the caption in v4
    expect(document.querySelector("dialog")?.textContent).toContain(imageHostHr.altUnavailable);
    expect(calls).toHaveLength(0);
    await insertFromDialog();
    expect(calls[0]).toMatchObject({ id: "work.attachments.post", input: { params: { assignmentId: ASSIGNMENT } } });
    expect(imageNodes()).toHaveLength(1);
    expect(imageNodes()[0]!.attrs).toMatchObject({ attachmentId: ATT, attachmentSha256: await sha256Hex(BYTES) });
    expect(message().textContent).toBe(imageHostHr.uploaded);
    expect(message().getAttribute("role")).toBe("status");
  });

  it("a v5 work accepts a caption without a description and cancellation uploads nothing", async () => {
    const { api, calls } = fakeApi({ post: await stored(), get: await readable() });
    await render(5, api);
    await pick(png());
    expect(dialogInputs()).toHaveLength(2);
    expect(document.querySelector("dialog")?.textContent).toContain(imageHostHr.altHint);
    expect(document.querySelector("dialog")?.textContent).not.toContain(imageHostHr.altUnavailable);
    expect(dialogInputs()[0]!.maxLength).toBe(500);
    const cancel = [...document.querySelectorAll<HTMLButtonElement>("dialog button")].find((b) => b.textContent === imageHostHr.cancel)!;
    await act(async () => { cancel.click(); });
    expect(calls).toHaveLength(0);
    expect(document.querySelector("dialog")).toBeNull();
    await pick(png());
    await typeInto(dialogInputs()[0]!, "Kompost, vlastita fotografija");
    await insertFromDialog();
    expect(imageNodes()[0]!.attrs).toMatchObject({ attachmentId: ATT, title: "Kompost, vlastita fotografija", alt: null });
  });

  it("uses the v5 character rules before uploading and counts astral characters once", async () => {
    const { api, calls } = fakeApi({ post: await stored(), get: await readable() });
    await render(5, api);
    await pick(png());
    for (const invalid of ["a\u200bb", "a".repeat(501)]) {
      await typeInto(dialogInputs()[1]!, invalid);
      await insertFromDialog();
      expect(calls).toHaveLength(0);
      expect(dialogInputs()[1]!.getAttribute("aria-invalid")).toBe("true");
    }
    const alt = "a".repeat(499) + "🌳";
    await typeInto(dialogInputs()[1]!, alt);
    await insertFromDialog();
    expect(imageNodes()[0]!.attrs?.alt).toBe(alt);
  });

  it("reports a refused v5 insertion after uploading the file and keeps the original document", async () => {
    const { api, calls } = fakeApi({ post: await stored(), get: await readable() });
    await render(5, api, ASSIGNMENT, { type: "doc", content: [
      { type: "paragraph", attrs: { nodeId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" } },
    ] });
    const before = editor!.state.doc;
    const refused = refuseDocumentEdits();
    await pick(png());
    await typeInto(dialogInputs()[1]!, "Ogledni vrt");
    await insertFromDialog();
    expect(calls.filter((c) => c.id === "work.attachments.post")).toHaveLength(1);
    expect(refused).toHaveBeenCalledOnce();
    expect(editor!.state.doc).toBe(before);
    expect(imageNodes()).toHaveLength(0);
    expect(message().getAttribute("role")).toBe("alert");
    expect(message().textContent).toBe(imageHostHr.insertRefused);
  });

  it("does not dispatch a partial insertion when the new image cannot be located", async () => {
    const { api } = fakeApi({ post: await stored(), get: await readable() });
    await render(5, api, ASSIGNMENT, { type: "doc", content: [
      { type: "paragraph", attrs: { nodeId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" } },
    ] });
    const before = editor!.getJSON();
    await pick(png());
    await typeInto(dialogInputs()[1]!, "Vrt");
    vi.spyOn(StepMap.prototype, "forEach").mockImplementation(() => {});
    await insertFromDialog();
    expect(editor!.getJSON()).toEqual(before);
    expect(message().getAttribute("role")).toBe("alert");
    expect(message().textContent).toBe(imageHostHr.altRefused);
  });

  it.each(["start", "middle", "end"])("keeps the v5 description on insertion at paragraph %s and one undo removes both", async (where) => {
    const { api } = fakeApi({ post: await stored(), get: await readable() });
    const view = await render(5, api, ASSIGNMENT, { type: "doc", content: [
      { type: "image", attrs: { widthPercent: 100, align: "center", landscape: false, attachmentId: ATT, attachmentSha256: await sha256Hex(BYTES), alt: "Prva slika" } },
      { type: "paragraph", content: [{ type: "text", text: "Ogledni odlomak." }] },
    ] });
    await act(async () => { editor!.commands.setTextSelection(where === "end" ? editor!.state.doc.content.size - 1 : where === "start" ? 2 : 5); });
    await pick(png());
    await typeInto(dialogInputs()[0]!, "Vrt");
    await typeInto(dialogInputs()[1]!, "  Tri gredice uz zid  ");
    await insertFromDialog();
    expect(imageNodes().map((n) => n.attrs?.alt)).toEqual(["Prva slika", "Tri gredice uz zid"]);
    expect(view.element.querySelector('[aria-label="Tri gredice uz zid"]')).not.toBeNull();
    const saved = tiptapToCanonicalV5(editor!.getJSON());
    if (!saved.ok) throw new Error(JSON.stringify(saved.errors));
    expect(saved.doc.nodes.filter((n) => n.type === "image")[1]).toMatchObject({ title: "Vrt", alt: "Tri gredice uz zid" });
    await act(async () => { editor!.commands.undo(); });
    expect(imageNodes().map((n) => n.attrs?.alt)).toEqual(["Prva slika"]);
  });

  it("draws the picked picture on a canvas in the dialog, never through an object URL, and hides one it cannot read", async () => {
    const draws: unknown[][] = [];
    let readable = true;
    const close = vi.fn();
    vi.stubGlobal("createImageBitmap", async () => { if (!readable) throw new Error("decode"); return { width: 2000, height: 1000, close }; });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: (...args: unknown[]) => { draws.push(args.slice(1)); } } as never);
    const objectUrl = vi.fn();
    vi.stubGlobal("URL", Object.assign(class extends URL {}, { createObjectURL: objectUrl }));
    try {
      await render(4, fakeApi({}).api);
      const preview = () => document.querySelector<HTMLCanvasElement>("dialog canvas[data-image-preview]")!;
      await pick(png());
      await vi.waitFor(() => expect(preview().hidden).toBe(false));
      expect(draws).toEqual([[0, 0, 1000, 500]]);
      expect(close).toHaveBeenCalledOnce();
      expect(objectUrl).not.toHaveBeenCalled();
      expect(document.querySelector("dialog img")).toBeNull();
      readable = false;
      await pick(new File([BYTES], "b.png", { type: "image/png" }));
      await vi.waitFor(() => expect(preview().hidden).toBe(true));
      expect(draws).toHaveLength(1);
    } finally { vi.unstubAllGlobals(); }
  });

  it("shows the size and type refusals as alerts and inserts nothing", async () => {
    const big = fakeApi({ post: { ok: false, status: 413, code: "body_too_large" } });
    await render(4, big.api);
    await pickAndInsert(png());
    expect(imageNodes()).toHaveLength(0);
    expect(message().textContent).toBe(`Datoteka za prijenos veća je od ${MAX_IMAGE_BYTES / 1024 ** 2} MiB. Smanjite sliku pa pokušajte ponovno.`);
    expect(message().getAttribute("role")).toBe("alert");
    await pick(new File([BYTES], "a.gif", { type: "image/gif" }));
    expect(message().textContent).toBe("Odaberite PNG, JPEG ili WebP sliku do 12 MiB.");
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

  it.each([[20_001, 100], [10_001, 5000]])("explains the display limits for a %i by %i image before decoding", async (width, height) => {
    const bytes = BYTES.slice();
    const header = new DataView(bytes.buffer);
    header.setUint32(16, width);
    header.setUint32(20, height);
    const sha = await sha256Hex(bytes);
    const get = await readable();
    const { api } = fakeApi({ get: { ...get, body: { ...get.body, imageBase64: b64(bytes), attachmentSha256: sha, pixelWidth: width, pixelHeight: height } } });
    const decode = vi.fn();
    vi.stubGlobal("createImageBitmap", decode);
    try {
      const { element } = await render(4, api, ASSIGNMENT, { type: "doc", content: [
        { type: "image", attrs: { attachmentId: ATT, attachmentSha256: sha, widthPercent: 60, align: "center", landscape: false } },
        { type: "paragraph" },
      ] });
      const alert = element.querySelector("[data-image-status]");
      expect(alert?.getAttribute("role")).toBe("alert");
      expect(alert?.textContent).toContain("50 megapiksela");
      expect(alert?.textContent).toContain("20 000 piksela");
      expect(alert?.textContent).toContain("Zamijenite");
      expect(decode).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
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
    await vi.waitFor(() => expect(draws).toHaveLength(1));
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

  describe("the resize handle (ED-OKVIR-I-RUCICA)", () => {
    const handle = () => editor!.view.dom.querySelector<HTMLElement>("[data-image-resize]")!;
    const choose = () => act(() => { editor!.commands.setNodeSelection(0); });
    const leave = () => act(() => { editor!.commands.setTextSelection(2); });
    /** A work with one attached picture that is drawn on the sheet. */
    const drawn = async () => {
      vi.stubGlobal("createImageBitmap", async () => ({ width: 7, height: 3, close() {} }));
      vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: () => {} } as never);
      const attrs = { attachmentId: ATT, attachmentSha256: await sha256Hex(BYTES), widthPercent: 60, align: "center", landscape: false, title: "" };
      const view = await render(4, fakeApi({ get: await readable() }).api, ASSIGNMENT, { type: "doc", content: [{ type: "image", attrs }, { type: "paragraph" }] });
      await vi.waitFor(() => { expect(view.element.querySelector("canvas")!.hidden).toBe(false); });
    };
    afterEach(() => { vi.unstubAllGlobals(); });

    it("is shown only while the picture is chosen", async () => {
      await drawn();
      leave();
      expect(handle().hidden).toBe(true);
      choose();
      expect(handle().hidden).toBe(false);
      leave();
      expect(handle().hidden).toBe(true);
    });

    it("is hidden in read-only mode and returns once writing opens", async () => {
      await drawn();
      choose();
      act(() => { editor!.setEditable(false, false); });
      expect(handle().hidden).toBe(true);
      act(() => { editor!.setEditable(true, false); });
      expect(handle().hidden).toBe(false);
    });

    it("stays, with the picture chosen, after a new width", async () => {
      await drawn();
      choose();
      act(() => { handle().dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true })); });
      expect(imageNodes()[0]!.attrs!.widthPercent).toBe(61);
      expect(editor!.isActive("image")).toBe(true);
      expect(handle().hidden).toBe(false);
    });

    it("is never shown for a picture without an attachment", async () => {
      const attrs = { attachmentId: "", attachmentSha256: "", widthPercent: 60, align: "center", landscape: false, title: "" };
      await render(4, fakeApi({}).api, ASSIGNMENT, { type: "doc", content: [{ type: "image", attrs }, { type: "paragraph" }] });
      choose();
      expect(handle().hidden).toBe(true);
    });
  });

  it("adjusts the image with the keyboard and respects read-only mode", async () => {
    const content = { type: "doc", content: [{ type: "image", attrs: { attachmentId: "", attachmentSha256: "", widthPercent: 50, align: "center", landscape: false, title: "" } }, { type: "paragraph" }] };
    const view = await render(4, fakeApi({}).api, ASSIGNMENT, content);
    const handle = view.element.querySelector<HTMLElement>("[data-image-resize]")!;
    const press = (key: string, shiftKey = false) => act(() => {
      handle.dispatchEvent(new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true }));
    });
    expect(handle.getAttribute("role")).toBe("slider");
    press("ArrowRight");
    expect(imageNodes()[0]!.attrs!.widthPercent).toBe(51);
    press("ArrowLeft", true);
    expect(handle.getAttribute("aria-valuenow")).toBe("41");
    press("Home");
    expect(imageNodes()[0]!.attrs!.widthPercent).toBe(20);
    press("End");
    expect(imageNodes()[0]!.attrs!.widthPercent).toBe(100);
    act(() => { editor!.setEditable(false, false); });
    press("ArrowLeft");
    expect(imageNodes()[0]!.attrs!.widthPercent).toBe(100);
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
    // Synthetic events do not register an active hardware pointer in jsdom.
    Object.defineProperty(handle, "setPointerCapture", { configurable: true, value: vi.fn() });
    const fire = (type: string, clientX: number) => act(() => { handle.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX, button: 0 })); });
    for (const cancel of ["pointercancel", "lostpointercapture"]) {
      fire("pointerdown", 500);
      fire("pointermove", 600);
      expect(handle.parentElement!.style.width).toBe("40%");
      fire(cancel, 600);
      expect(handle.parentElement!.style.width).toBe("30%");
      expect(imageNodes()[0]!.attrs!.widthPercent).toBe(30);
    }
    // A release can arrive either before or after the resize event.
    for (const resizeFirst of [true, false]) {
      fire("pointerdown", 500);
      fire("pointermove", 600);
      Object.defineProperty(figure, "clientWidth", { configurable: true, value: 500 });
      if (resizeFirst) window.dispatchEvent(new Event("resize"));
      fire("pointerup", 600);
      expect(handle.parentElement!.style.width).toBe("30%");
      expect(imageNodes()[0]!.attrs!.widthPercent).toBe(30);
      Object.defineProperty(figure, "clientWidth", { configurable: true, value: 1000 });
    }
    fire("pointerdown", 500);
    fire("pointermove", 600);
    fire("pointerup", 600);
    // A centred picture grows on both sides: (300 + 2 * 50) / 1000 = 40 %, not the 80 % the unzoomed sums would give.
    expect(editor!.getJSON().content![0]!.attrs!.widthPercent).toBe(40);
  });
});

describe("ImagePlacement", () => {
  const press = async (label: string) => {
    const button = [...document.querySelectorAll("button")].find((b) => b.textContent === label)!;
    await act(async () => { button.click(); });
  };
  async function openPlacement() {
    HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
    HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
    await render(4, fakeApi({}).api, ASSIGNMENT, { type: "doc", content: [
      { type: "image", attrs: { attachmentId: "", attachmentSha256: "", widthPercent: 45, align: "center", landscape: false, title: "Plan" } },
      { type: "paragraph", content: [{ type: "text", text: "Opis plana" }] },
    ] });
    act(() => { editor!.commands.setTextSelection(2); });
    const canvas = editor!.view.dom.querySelector("canvas")!;
    const touch = () => Object.assign(new Event("pointerdown", { cancelable: true }), { pointerType: "touch", isPrimary: true });
    act(() => {
      expect(canvas.dispatchEvent(touch())).toBe(false);
      canvas.dispatchEvent(new Event("pointercancel"));
      canvas.click();
    });
    expect(editor!.state.selection.from).toBe(2);
    act(() => { canvas.dispatchEvent(touch()); canvas.click(); });
    expect(editor!.state.selection.from).toBe(0);
    await press(imageHostHr.placement);
    await press(imageHostHr.right);
  }

  it("keeps wrapping local and applies the supported attributes in one undoable edit", async () => {
    await openPlacement();
    const before = imageNodes()[0]!.attrs;
    act(() => { document.querySelector<HTMLInputElement>('dialog input[type="checkbox"]')!.click(); });
    expect(document.querySelector('dialog [data-wrap]')).not.toBeNull();
    expect(imageNodes()[0]!.attrs).toEqual(before);
    await press(imageHostHr.apply);
    expect(imageNodes()[0]!.attrs).toEqual({ ...before, align: "right" });
    act(() => { editor!.commands.undo(); });
    expect(imageNodes()[0]!.attrs).toEqual(before);
  });

  it("explains temporary wrapping when switching sides and keeps the original on cancel", async () => {
    await openPlacement();
    const before = editor!.state.doc;
    act(() => { document.querySelector<HTMLInputElement>('dialog input[type="checkbox"]')!.click(); });
    const status = () => document.querySelector('dialog [role="status"]')?.textContent;
    expect(status()).toBe(imageHostHr.previewOnly);
    await press(imageHostHr.center);
    expect(status()).toBe(imageHostHr.wrapHint);
    expect(document.querySelector('dialog [data-wrap]')).toBeNull();
    await press(imageHostHr.left);
    expect(status()).toBe(imageHostHr.previewOnly);
    await press(imageHostHr.cancelPlacement);
    expect(editor!.state.doc).toBe(before);
  });

  it("rejects a stale edit even if the image remains in the same position", async () => {
    await openPlacement();
    act(() => { editor!.commands.setTextSelection(2); });
    await press(imageHostHr.apply);
    expect(document.querySelector("dialog")?.textContent).toContain(imageHostHr.changed);
    expect(imageNodes()[0]!.attrs!.align).toBe("center");
  });

  it("cuts the picture in one undoable edit and keeps the whole picture for the next cut", async () => {
    vi.stubGlobal("createImageBitmap", async () => ({ width: 200, height: 100, close() {} }));
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: vi.fn() } as never);
    const sha = await sha256Hex(BYTES);
    await render(4, fakeApi({ get: await readable() }).api, ASSIGNMENT, { type: "doc", content: [
      { type: "image", attrs: { attachmentId: ATT, attachmentSha256: sha, widthPercent: 50, align: "center", landscape: false, title: "Plan" } },
      { type: "paragraph" },
    ] });
    await act(async () => { await new Promise((done) => setTimeout(done, 20)); });
    const canvas = editor!.view.dom.querySelector("canvas")!;
    expect(canvas.hidden).toBe(false);
    act(() => { editor!.commands.setNodeSelection(0); });
    const before = imageNodes()[0]!.attrs;
    const slide = (label: string, value: string) => act(() => {
      const input = [...document.querySelectorAll("dialog label")].find((l) => l.textContent === label)!.querySelector("input")!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const applyCrop = async () => { await act(async () => { document.querySelector<HTMLButtonElement>("dialog button:last-of-type:not([aria-label])")!.click(); }); };
    await press(tableImageMessages.crop);
    await press(imageHostHr.cropSliders);
    slide(tableImageMessages.cropLeft, "25");
    slide(tableImageMessages.cropTop, "10");
    expect(imageNodes()[0]!.attrs).toEqual(before);
    await applyCrop();
    expect(imageNodes()[0]!.attrs).toEqual({ ...before, crop: { left: 25, top: 10, right: 0, bottom: 0 } });
    // 75 % of 200 by 90 % of 100: the window has the shape of the kept part, over a canvas that is still whole.
    expect(canvas.parentElement!.style.aspectRatio).toBe("15000 / 9000");
    expect([canvas.width, canvas.height]).toEqual([200, 100]);
    act(() => { editor!.commands.undo(); });
    expect(imageNodes()[0]!.attrs).toEqual(before);
    expect(canvas.parentElement!.style.aspectRatio).toBe("");
    vi.unstubAllGlobals();
  });

  const NEXT = "44444444-4444-4444-8444-444444444444";
  const cuttable = async (version: 4 | 5 = 4) => {
    vi.stubGlobal("createImageBitmap", async () => ({ width: 200, height: 100, close() {} }));
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: vi.fn() } as never);
    const sha = await sha256Hex(BYTES);
    const uploaded = await stored();
    const fake = fakeApi({ post: { ...uploaded, body: { ...uploaded.body, attachmentId: NEXT } }, get: await readable() });
    await render(version, fake.api, ASSIGNMENT, { type: "doc", content: [
      { type: "image", attrs: { attachmentId: ATT, attachmentSha256: sha, widthPercent: 50, align: "center", landscape: false,
        title: "Plan", crop: { left: 5, top: 0, right: 0, bottom: 0 } } },
      { type: "paragraph" },
    ] });
    await act(async () => { await new Promise((done) => setTimeout(done, 20)); });
    act(() => { editor!.commands.setNodeSelection(0); });
    return fake;
  };
  const stage = () => editor!.view.dom.querySelector<HTMLElement>("[data-image-crop]");
  const edge = (side: string) => stage()!.querySelector<HTMLElement>(`[data-side="${side}"]`)!;
  const key = (target: Element, name: string, shiftKey = false) => act(() => { target.dispatchEvent(new KeyboardEvent("keydown", { key: name, shiftKey, bubbles: true })); });
  const pointer = (target: Element, type: string, clientX: number) => act(() => {
    target.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, clientX, clientY: 0 }), { pointerId: 1 }));
  });

  it("cuts on the sheet by dragging an edge or with arrows, and writes it in one step only when applied", async () => {
    await cuttable();
    const before = imageNodes()[0]!.attrs;
    await press(tableImageMessages.crop);
    expect(document.querySelector("dialog")).toBeNull();
    expect(edge("left").getAttribute("aria-valuenow")).toBe("5");
    vi.spyOn(stage()!, "getBoundingClientRect").mockReturnValue({ width: 200, height: 100 } as DOMRect);
    Object.defineProperty(edge("right"), "setPointerCapture", { configurable: true, value: vi.fn() });
    pointer(edge("right"), "pointerdown", 190);
    pointer(edge("right"), "pointermove", 150);
    pointer(edge("right"), "pointerup", 150);
    pointer(edge("right"), "pointermove", 0); // the drag is over
    key(edge("top"), "ArrowDown", true);
    key(edge("bottom"), "End");
    expect(imageNodes()[0]!.attrs).toEqual(before);
    await press(imageHostHr.cropApply);
    expect(stage()).toBeNull();
    expect(imageNodes()[0]!.attrs).toEqual({ ...before, crop: { left: 5, top: 10, right: 20, bottom: 45 } });
    act(() => { editor!.commands.undo(); });
    expect(imageNodes()[0]!.attrs).toEqual(before);
    vi.unstubAllGlobals();
  });

  it("leaves the picture as it was on Escape, on Odustani and when the selection goes elsewhere", async () => {
    await cuttable();
    const before = editor!.state.doc;
    const leave = [
      () => key(edge("left"), "Escape"),
      () => press(imageHostHr.cancel),
      () => act(() => { editor!.commands.setTextSelection(2); }),
    ];
    for (const cancel of leave) {
      act(() => { editor!.commands.setNodeSelection(0); });
      await press(tableImageMessages.crop);
      key(edge("left"), "ArrowRight");
      await cancel();
      expect(stage()).toBeNull();
      expect(editor!.view.dom.querySelector("canvas")!.parentElement!.style.display).toBe("");
    }
    expect(editor!.state.doc).toBe(before);
    vi.unstubAllGlobals();
  });

  it("reports a refused replacement and keeps the old attachment, crop and caption", async () => {
    try {
      const { calls } = await cuttable();
      const before = editor!.state.doc;
      const refused = refuseDocumentEdits();
      await press(imageHostHr.replace);
      await pick(png());
      expect(calls.filter((c) => c.id === "work.attachments.post")).toHaveLength(1);
      expect(refused).toHaveBeenCalledOnce();
      expect(editor!.state.doc).toBe(before);
      expect(message().getAttribute("role")).toBe("alert");
      expect(message().textContent).toBe(imageHostHr.changed);
    } finally { vi.unstubAllGlobals(); }
  });

  it("replaces the file of a picture, keeping its caption and width, in one undoable step", async () => {
    const { calls } = await cuttable(5);
    let picture = -1;
    editor!.state.doc.descendants((node, pos) => { if (node.type.name === "image") picture = pos; });
    // Marks belong to the file they were drawn on (ED-POB-142).
    const marks = { scale: { width: 2500, unit: "um" }, annotations: [{ kind: "number", color: "red", at: { x: 1, y: 1 }, value: 1 }] };
    await act(async () => { editor!.view.dispatch(editor!.state.tr.setNodeMarkup(picture, undefined, { ...imageNodes()[0]!.attrs, ...marks })); });
    await act(async () => { editor!.commands.setNodeSelection(picture); });
    const before = imageNodes()[0]!.attrs;
    const click = vi.spyOn(document.querySelector<HTMLInputElement>("[data-image-picker]")!, "click");
    await press(imageHostHr.replace);
    expect(click).toHaveBeenCalledOnce();
    await pick(png());
    expect(document.querySelector("dialog")).toBeNull();
    expect(calls.filter((c) => c.id === "work.attachments.post")).toHaveLength(1);
    expect(imageNodes()).toHaveLength(1);
    expect(before).toMatchObject(marks);
    expect(imageNodes()[0]!.attrs).toEqual({ ...before, attachmentId: NEXT, crop: null, alt: null, scale: null, annotations: null });
    expect(message().textContent).toBe(imageHostHr.replaced);
    act(() => { editor!.commands.undo(); });
    expect(imageNodes()[0]!.attrs).toEqual(before);
    vi.unstubAllGlobals();
  });
});

describe("direct picture ingress", () => {
  it("leaves ordinary text, Word and synthetic events alone and refuses unsupported, oversized and multiple files", async () => {
    const { api, calls } = fakeApi({});
    const { paste } = await render(4, api);
    expect(await paste([], { "text/plain": "Tekst" })).not.toHaveBeenCalled();
    expect(await paste([png()], { "text/html": "<p class=MsoNormal>Tekst</p>" })).not.toHaveBeenCalled();
    expect(await paste([png()], {}, false)).not.toHaveBeenCalled();
    expect(await paste([new File([BYTES], "a.gif", { type: "image/gif" })])).toHaveBeenCalled();
    expect(message().textContent).toBe(tableImageMessages.failed.type);
    const big = png();
    Object.defineProperty(big, "size", { value: 12 * 1024 * 1024 + 1 });
    await paste([big]);
    expect(message().textContent).toBe("Odabrana datoteka veća je od 12 MiB. Odaberite manju sliku.");
    expect(message().getAttribute("role")).toBe("alert");
    await paste([png(), png()]);
    expect(message().textContent).toBe(imageHostHr.oneImage);
    expect(dialogInputs()).toHaveLength(0);
    expect(calls).toHaveLength(0);
  });

  it("keeps the selected words and restores the original selection on undo", async () => {
    const { api } = fakeApi({ post: await stored(), get: await readable() });
    const { paste } = await render(5, api, ASSIGNMENT, { type: "doc", content: [
      { type: "paragraph", attrs: { nodeId: ASSIGNMENT }, content: [{ type: "text", text: "Prije poslije" }] },
    ] });
    editor!.commands.setTextSelection({ from: 1, to: 6 });
    const before = editor!.state;
    await paste([png()]);
    expect(editor!.state.doc.toJSON()).toEqual(before.doc.toJSON());
    expect(editor!.state.selection.toJSON()).toEqual(before.selection.toJSON());
    await insertFromDialog();
    expect(message().textContent).toBe(imageHostHr.uploaded);
    expect(imageNodes()).toHaveLength(1);
    expect(editor!.state.doc.textContent).toBe(before.doc.textContent);
    await act(async () => { editor!.commands.undo(); });
    expect(editor!.state.doc.eq(before.doc)).toBe(true);
    expect(editor!.state.selection.eq(before.selection)).toBe(true);
  });

  it("rejects a changed selection before upload and leaves no undo entry after a refused transaction", async () => {
    const { api, calls } = fakeApi({ post: await stored(), get: await readable() });
    const { paste } = await render(4, api, ASSIGNMENT, { type: "doc", content: [
      { type: "paragraph", content: [{ type: "text", text: "Tekst" }] },
    ] });
    await paste([png()]);
    await act(async () => { editor!.commands.setTextSelection(3); });
    await insertFromDialog();
    expect(calls).toHaveLength(0);
    expect(message().textContent).toBe(imageHostHr.changed);
    const refused = refuseDocumentEdits();
    await paste([png()]);
    await insertFromDialog();
    expect(refused).toHaveBeenCalled();
    expect(message().textContent).toBe(imageHostHr.insertRefused);
    expect(editor!.can().undo()).toBe(false);
    expect(imageNodes()).toHaveLength(0);
  });

  it("ignores an upload which returns after switching work", async () => {
    let finish!: (answer: unknown) => void;
    const upload = new Promise(resolve => { finish = resolve; });
    const { api, calls } = fakeApi({ post: upload });
    const { paste, switchWork } = await render(4, api);
    await paste([png()]);
    const button = [...document.querySelectorAll<HTMLButtonElement>("dialog button")].find(b => b.textContent === imageHostHr.insertLabel)!;
    await act(async () => button.click());
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    await switchWork();
    await act(async () => finish(await stored()));
    expect(imageNodes()).toHaveLength(0);
    expect(editor!.can().undo()).toBe(false);
    expect(message().textContent).toBe("");
  });
});

// ED-POB-143: every allowed format is shown on the sheet and leaves in the export, as the png or jpeg the work holds.
describe("allowed picture formats", () => {
  const SMALL_PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpRfwAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
  // The canvas writes a png longer than the picked one and a jpeg longer still, so a png stays a png.
  const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 0, 2, 0, 3, 1, 1, 0x11, 0, 0xff, 0xd9]);
  const LONG_PNG = Uint8Array.from([...SMALL_PNG, ...new Array<number>(64).fill(0)]);
  const WEBP = Uint8Array.from([...new TextEncoder().encode("RIFF0000WEBPVP8 ")]);

  it.each([
    ["image/png", SMALL_PNG, "image/png", "slike/slika-1.png"],
    ["image/jpeg", JPEG, "image/jpeg", "slike/slika-1.jpg"],
    ["image/webp", WEBP, "image/jpeg", "slike/slika-1.jpg"],
  ])("shows a picked %s on the sheet and puts it in the export", async (picked, bytes, kept, path) => {
    const drawn: string[] = [];
    vi.stubGlobal("createImageBitmap", async (blob: Blob) => { drawn.push(blob.type); return { width: 3, height: 2, close() {} }; });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: () => {},
      getImageData: () => ({ data: Uint8ClampedArray.from({ length: 24 }, (_, i) => (i % 4 === 3 ? 255 : i * 7)) }),
    } as never);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done, type) => done(new Blob([type === "image/png" ? LONG_PNG : Uint8Array.from([...JPEG, ...new Array<number>(256).fill(0)])], { type })));
    let held: { imageBase64: string; mediaType: string; attachmentSha256: string } | null = null;
    const api = (async (route: string, input: { body?: { imageBase64: string } }) => {
      if (route === "work.attachments.post") {
        const sent = Uint8Array.from(atob(input.body!.imageBase64), (c) => c.charCodeAt(0));
        held = { imageBase64: input.body!.imageBase64, mediaType: sent[0] === 0x89 ? "image/png" : "image/jpeg", attachmentSha256: (await sha256Hex(sent))! };
        return { ok: true, status: 201, body: { attachmentId: ATT, ...held } };
      }
      if (route === "work.attachments.get") return { ok: true, status: 200, body: { attachmentId: ATT, ...held!, pixelWidth: 3, pixelHeight: 2 } };
      return { ok: false };
    }) as unknown as ImageApi;
    const view = await render(4, api);
    await act(async () => { view.api().open(); });
    await pickAndInsert(new File([bytes], "slika", { type: picked }));

    expect(imageNodes()[0]!.attrs).toMatchObject({ attachmentId: ATT });
    await vi.waitFor(() => { expect(view.element.querySelector<HTMLCanvasElement>("figure[data-image] canvas")!.hidden).toBe(false); });
    expect(drawn.at(-1)).toBe(kept);

    const doc = tiptapToCanonicalV5(editor!.getJSON());
    if (!doc.ok) throw new Error("document");
    const built = await buildLatexPackage(doc.doc as never, "Rad", { inText: () => "", entry: () => "", order: (l) => l }, (id) => readAttachment(api, id));
    if (!built.ok) throw new Error(built.reason);
    expect(built).toMatchObject({ fileName: "rad.zip", images: 1 });
    // The stored zip keeps names and bytes as they are.
    const zip = new TextDecoder("latin1").decode(await built.blob.arrayBuffer());
    expect(zip).toContain(path);
    expect(zip).toContain(new TextDecoder("latin1").decode(Uint8Array.from(atob(held!.imageBase64), (c) => c.charCodeAt(0))));
  });
});
