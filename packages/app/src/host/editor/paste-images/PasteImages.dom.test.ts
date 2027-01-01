// @vitest-environment jsdom
// ED-POB-92: the pictures of a paste from Word. What the browser hands over takes the place of its mark, the rest is
// asked for by name; every change is one undo step and the record replays to the same document. Invented texts only.
import { webcrypto } from "node:crypto";

import { Editor, type JSONContent } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { findForbiddenTerms } from "../../../../../../scripts/forbidden-terms/terms.ts";
import { isAppChange } from "../../../../../../src/components/editor/origin/origin-tracker";
import type { UploadResult } from "../../../../../../src/components/editor/rich/table-image/attachment";
import { tableImageMessages } from "../../../../../../src/components/editor/rich/table-image/messages.hr";
import type { CanonicalDocumentV4, CanonicalDocumentV5 } from "../../../../../editor-core/src/document/document/schema";
import { revisionZeroDocumentV4, revisionZeroDocumentV5 } from "../../../../../editor-core/src/document/document/revision-zero";
import { replayEvidenceSegmentsV2 } from "../../../../../editor-core/src/document/forensics/evidence-replay-v2";
import type { JcsJsonValue } from "../../../../../editor-core/src/document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../../../../../editor-core/src/document/forensics/replay/edit-steps-versioned-browser-replayer";
import { changeOf, EvidenceRecorder } from "../../../../../editor-core/src/editor/capture";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { canonicalToTiptapV4, tiptapToCanonicalV4, tiptapToCanonicalV5 } from "../../../../../editor-core/src/editor/interop-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { imageHostHr } from "../image/messages.hr";
import { offerFormula } from "./formula-offer";
import { pasteImagesHr as t } from "./messages.hr";
import { captionTitle } from "./paste-images";
import { PasteImages } from "./PasteImagesHost";
import { rtfPictures } from "./rtf-pictures";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
if (!globalThis.crypto?.subtle) vi.stubGlobal("crypto", webcrypto);
// The page's own copy makes objects of another realm, which the check of the document does not take for plain ones.
vi.stubGlobal("structuredClone", (value: unknown) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value))));
const rect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) }) as DOMRect;
for (const proto of [Range.prototype, Element.prototype] as { getClientRects: unknown; getBoundingClientRect: unknown }[]) {
  proto.getClientRects ??= () => [rect()] as unknown as DOMRectList;
  proto.getBoundingClientRect ??= rect;
}
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

const id = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-00000000000${n}`;
const pict = (hex: string, kind = "pngblip", extra = "") => `{\\*\\shppict{\\pict{\\*\\picprop{\\sp{\\sn x}{\\sv 1}}}\\picw10${extra}\\${kind}\\bliptag-12{\\*\\blipuid 89ab}\n${hex.slice(0, 2)}\n${hex.slice(2)}}}{\\nonshppict{\\pict\\wmetafile8 0102}}`;
const rtf = (...body: string[]) => `{\\rtf1\\ansi{\\*\\listpicture${pict("ffff")}}{\\header ${pict("eeee")}}Tekst \\'9a \\{ ${body.join(" ")}\\par}`;
const p = (body: string) => `<p class="MsoNormal">${body}</p>`;
const img = (alt = "") => `<img src="file:///C:/Temp/slika.png"${alt ? ` alt="${alt}"` : ""}>`;

describe("the pictures in Word's RTF", () => {
  it("gives the bytes in the order of the text, without second copies, bullets and headers", () => {
    expect(rtfPictures(rtf(pict("0a0b0c"), pict("0d0e", "jpegblip"))).map((x) => x && [x.type, [...x.bytes]]))
      .toEqual([["image/png", [10, 11, 12]], ["image/jpeg", [13, 14]]]);
  });
  it("keeps the place of a drawing and of a cropped picture, but not their bytes", () => {
    expect(rtfPictures(rtf(pict("0a0b", "emfblip"), pict("0a0b", "pngblip", "\\piccropl0\\piccropr120"), pict("0a0b", "pngblip", "\\piccropl0"))).map((x) => x !== null))
      .toEqual([false, false, true]);
  });
  it("only takes pictures inside a complete RTF root group", () => {
    const document = rtf(pict("0a0b"));
    expect(rtfPictures(document.slice(0, -1))).toEqual([]);
    expect(rtfPictures(document + pict("0c0d")).map((x) => x?.bytes)).toEqual([new Uint8Array([10, 11])]);
  });
  it("jumps over raw bytes and takes nothing from another text", () => {
    expect(rtfPictures(`{\\rtf1{\\pict\\pngblip\\bin3 }{\\}${pict("0a0b")}}`).at(-1)?.bytes).toEqual(new Uint8Array([10, 11]));
    expect(rtfPictures("{\\pict\\pngblip 0a0b}")).toEqual([]);
    expect(rtfPictures("{\\rtf1 {\\pict\\pngblip 0a0")).toEqual([]);
  });
});

describe("the pictures of a paste from Word", () => {
  let root: Root | undefined;
  let editor: Editor;
  let recorder: EvidenceRecorder;
  let initial: CanonicalDocumentV4 | CanonicalDocumentV5;
  let sent: Blob[];
  let answer: (n: number) => UploadResult | Promise<UploadResult>;
  afterEach(() => { act(() => root?.unmount()); editor?.destroy(); document.body.innerHTML = ""; });

  const mount = async (version: 4 | 5 = 4) => {
    const node = (n: number, text: string) => ({ type: "paragraph", id: id(n), children: text ? [{ type: "text", text, marks: [] }] : [] });
    initial = { ...(version === 5 ? revisionZeroDocumentV5() : revisionZeroDocumentV4()), nodes: [node(1, "Uvod."), node(2, ""), node(3, "Iza.")] } as unknown as CanonicalDocumentV4 | CanonicalDocumentV5;
    recorder = new EvidenceRecorder(undefined, version);
    editor = new Editor({
      element: document.body.appendChild(document.createElement("div")), enableCoreExtensions: V4_CORE_EXTENSIONS,
      extensions: version === 5 ? createEditorExtensionsV5() : createEditorExtensionsV4(), content: canonicalToTiptapV4(initial) as JSONContent,
    });
    let clock = 0;
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      if (!transaction.docChanged) return;
      recorder.record(changeOf([transaction, ...appendedTransactions], "editor", clock += 1000));
      recorder.close();
    });
    editor.commands.setTextSelection(8);
    sent = [];
    answer = (n) => ({ ok: true, value: { attachmentId: id(n), attachmentSha256: String(n).repeat(64) } });
    const upload = async (file: Blob) => { sent.push(file); return answer(sent.length); };
    root = createRoot(document.body.appendChild(document.createElement("div")));
    await act(async () => { root!.render(h(PasteImages, { editor, upload, allowAlt: version === 5 })); });
  };
  const settle = () => act(async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0)); });
  const paste = async (html: string, more: Record<string, string> = {}, files: File[] = []) => {
    const event = new Event("paste", { bubbles: true, cancelable: true });
    const data: Record<string, string> = { "text/html": html, "text/plain": "x", ...more };
    Object.defineProperty(event, "clipboardData", { value: { getData: (kind: string) => data[kind] ?? "", types: Object.keys(data), files } });
    await act(async () => { editor.view.dom.dispatchEvent(event); });
    await settle();
  };
  const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === label);
  const click = async (label: string) => { await act(async () => { button(label)!.click(); }); await settle(); };
  const pick = async (file: File) => {
    const input = document.querySelector<HTMLInputElement>("[data-paste-image-picker]")!;
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
  };
  const png = () => new File([new Uint8Array([1])], "graf.png", { type: "image/png" });
  const offer = () => document.querySelector("[data-paste-images]")?.textContent ?? null;
  const shape = () => editor.state.doc.content.content.map((b) => (b.type.name === "image" ? `#${String(b.attrs.attachmentId).at(-1)}` : b.textContent));
  const titles = () => editor.state.doc.content.content.filter((b) => b.type.name === "image").map((b) => b.attrs.title ?? null);
  const replays = async () => {
    const built = (await recorder.takeSegment({ documentId: "rad", sessionId: "s", segmentId: "g", evidenceProfileId: "p", sequenceFrom: 1, predecessorSegmentHash: null }))!;
    const replay = await replayEvidenceSegmentsV2(initial as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(initial.schemaVersion));
    const now = initial.schemaVersion === 5 ? tiptapToCanonicalV5(editor.getJSON()) : tiptapToCanonicalV4(editor.getJSON());
    expect([replay.ok, now.ok]).toEqual([true, true]);
    expect(replay.ok && JSON.parse(replay.canonicalDocument)).toEqual(now.ok && now.doc);
  };

  describe("a picture pasted on its own", () => {
    const insertPicture = () => act(async () => {
      editor.commands.insertContentAt(editor.state.doc.content.size, { type: "image", attrs: { nodeId: id(9), attachmentId: id(1), attachmentSha256: "1".repeat(64), widthPercent: 100, align: "center", landscape: false } });
    });
    const images = () => shape().filter((b) => b.startsWith("#")).length;
    /** As the image window does in the editor: it takes a lone picture's paste for itself. */
    const imageWindow = () => editor.view.dom.addEventListener("paste", (e) => { e.preventDefault(); e.stopImmediatePropagation(); }, true);
    let taken = () => {};
    afterEach(() => taken());

    it("is offered as a formula and stays until the formula is written", async () => {
      await mount();
      imageWindow();
      const open = vi.fn();
      taken = offerFormula(open);
      await paste("", { "text/plain": "" }, [png()]);
      await insertPicture();
      expect(document.body.textContent).toContain(t.formulaOffer);
      await click(t.writeFormula);
      expect(open).toHaveBeenCalledTimes(1);
      expect(images()).toBe(1);
      expect(button(t.writeFormula)).toBeUndefined();
      // What the formula window does on confirm: the selected picture gives way to the formula.
      await act(async () => { editor.commands.insertFormula("x^2"); });
      expect(images()).toBe(0);
      expect(editor.getJSON().content!.some((b) => b.type === "formula")).toBe(true);
    });

    it("is left alone when declined, and nothing is offered for other pictures or without a formula window", async () => {
      await mount();
      imageWindow();
      await paste("", { "text/plain": "" }, [png()]);
      await insertPicture();
      expect(document.body.textContent).not.toContain(t.formulaOffer);
      taken = offerFormula(vi.fn());
      await insertPicture();
      expect(document.body.textContent).not.toContain(t.formulaOffer);
      await paste("", { "text/plain": "" }, [png()]);
      await insertPicture();
      await click(t.keepPicture);
      expect(document.body.textContent).not.toContain(t.formulaOffer);
      expect(images()).toBe(3);
    });
  });

  it("puts the pictures of the RTF in the place of their marks; each is undone by itself", async () => {
    await mount();
    await paste(p(`Prije${img("Graf")}poslije`) + p(img()) + p(`Kraj${img()}`), { "text/rtf": rtf(pict("0a01"), pict("0a02", "jpegblip"), pict("0a03")) });
    expect(sent.map((f) => f.type)).toEqual(["image/png", "image/jpeg", "image/png"]);
    expect(shape()).toEqual(["Uvod.", "Prije", "#1", "poslije", "#2", "Kraj", "#3", "Iza."]);
    expect(offer()).toBeNull();
    expect(document.body.textContent).toContain(t.placed);
    await act(async () => { editor.commands.undo(); });
    expect(shape()).toEqual(["Uvod.", "Prije", "#1", "poslije", "#2", "Kraj[Slika nije umetnuta]", "Iza."]);
    await act(async () => { editor.commands.undo(); editor.commands.undo(); });
    expect(shape()).toEqual(["Uvod.", "Prije[Slika nije umetnuta – Graf]poslije", "[Slika nije umetnuta]", "Kraj[Slika nije umetnuta]", "Iza."]);
    await act(async () => { editor.commands.redo(); editor.commands.redo(); editor.commands.redo(); });
    expect(shape()).toEqual(["Uvod.", "Prije", "#1", "poslije", "#2", "Kraj", "#3", "Iza."]);
    await replays();
  });

  it("takes a picture written into the page, also in a page longer than the limit, and keeps Word's formatting", async () => {
    await mount();
    await paste(`<h1 class="MsoHeading1">Naslov</h1>${p("Tekst")}${p(`<img src="data:image/png;base64,${"AAAA".repeat(600_000)}">`)}`);
    expect(sent[0]!.size).toBe(1_800_000);
    expect(shape()).toEqual(["Uvod.", "Naslov", "Tekst", "#1", "Iza."]);
  });

  it("takes the one file beside a picture on its own, never beside a passage", async () => {
    await mount();
    await paste(p(img()), {}, [png()]);
    expect(shape()).toEqual(["Uvod.", "#1", "Iza."]);
    await paste(p(`Tekst ${img()}`), {}, [png()]);
    expect(sent).toHaveLength(1);
    expect(offer()).toContain(t.one(""));
  });

  it("does not guess when the RTF names another number of pictures", async () => {
    await mount();
    await paste(p(img("Graf")) + p(img()), { "text/rtf": rtf(pict("0a01")) });
    expect(sent).toHaveLength(0);
    expect(offer()).toContain(t.many(2, "Graf"));
  });

  it("names the picture by its caption, which becomes the title of the chosen file", async () => {
    await mount();
    await paste(p("Prije") + p(img()) + p("Slika 1. Kretanje cijena") + p(img("Karta")));
    expect(offer()).toContain(t.many(2, "Slika 1. Kretanje cijena"));
    await pick(png());
    expect(document.querySelector("dialog")?.textContent).toContain(imageHostHr.altUnavailable);
    expect(document.querySelectorAll("dialog input")).toHaveLength(1);
    expect(document.querySelector<HTMLInputElement>("dialog input")!.value).toBe("Kretanje cijena");
    await click(imageHostHr.insertLabel);
    expect(shape()).toEqual(["Uvod.", "Prije", "#1", "[Slika nije umetnuta – Karta]", "Iza."]);
    expect(titles()).toEqual(["Kretanje cijena"]);
    expect(offer()).toContain(t.one("Karta"));
    await pick(png());
    await click(imageHostHr.insertLabel);
    expect(shape()).toEqual(["Uvod.", "Prije", "#1", "#2", "Iza."]);
    expect(offer()).toBeNull();
    await replays();
  });

  it("keeps a v5 description and caption through a failed upload, refused insertion, undo and replay", async () => {
    await mount(5);
    await paste(p("Prije") + p(img()) + p("Slika 1. Kretanje cijena"));
    const before = shape();
    await pick(png());
    const inputs = document.querySelectorAll<HTMLInputElement>("dialog input");
    expect(inputs).toHaveLength(2);
    expect(document.querySelector("dialog")?.textContent).toContain(imageHostHr.altHint);
    const type = async (value: string) => act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(inputs[1], value);
      inputs[1]!.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await type("x".repeat(501));
    expect(button(imageHostHr.insertLabel)?.disabled).toBe(true);
    await type("  Cijena pada do svibnja.  ");
    answer = () => ({ ok: false, reason: "send" });
    await click(imageHostHr.insertLabel);
    expect(shape()).toEqual(before);
    const key = new PluginKey();
    editor.registerPlugin(new Plugin({ key, filterTransaction: (tr) => !tr.docChanged }));
    answer = () => ({ ok: true, value: { attachmentId: id(2), attachmentSha256: "a".repeat(64) } });
    await click(t.retry);
    expect(document.querySelector('[role="alert"]')!.textContent).toBe(t.refused);
    expect(shape()).toEqual(before);
    editor.unregisterPlugin(key);
    const inserted = vi.fn();
    editor.on("transaction", ({ transaction }) => { if (transaction.docChanged) inserted(isAppChange(transaction)); });
    await click(t.retry);
    expect(sent).toHaveLength(2);
    expect(inserted).toHaveBeenCalledExactlyOnceWith(true);
    const image = () => editor.state.doc.content.content.find((b) => b.type.name === "image")?.attrs;
    expect(image()).toMatchObject({ title: "Kretanje cijena", alt: "Cijena pada do svibnja.", attachmentId: id(2) });
    await act(async () => { editor.commands.undo(); });
    expect(shape()).toEqual(before);
    await act(async () => { editor.commands.redo(); });
    expect(image()?.alt).toBe("Cijena pada do svibnja.");
    await replays();
  });

  it("makes Word's caption the title once, and gives it back with Poništi", async () => {
    await mount();
    const release: ((r: UploadResult) => void)[] = [];
    answer = () => new Promise((resolve) => { release.push(resolve); });
    await paste(p(img()) + '<p class="MsoCaption"><i>Slika 3: Kretanje  cijena</i></p>' + p(img()) + p("Slika 4. Izvoz"), { "text/rtf": rtf(pict("0a01"), pict("0a02")) });
    // Whoever stands in a caption when it becomes the title keeps its line, empty, to write on.
    await act(async () => { editor.commands.setTextSelection(editor.state.doc.content.size - 7); });
    expect(editor.state.selection.$from.parent.textContent).toBe("Slika 4. Izvoz");
    for (const n of [1, 2]) {
      await act(async () => { release[n - 1]!({ ok: true, value: { attachmentId: id(n), attachmentSha256: String(n).repeat(64) } }); });
      await settle();
    }
    expect(shape()).toEqual(["Uvod.", "#1", "#2", "", "Iza."]);
    expect(titles()).toEqual(["Kretanje cijena", "Izvoz"]);
    await act(async () => { editor.commands.insertContent("Dalje"); });
    expect(shape()).toEqual(["Uvod.", "#1", "#2", "Dalje", "Iza."]);
    await act(async () => { editor.commands.undo(); editor.commands.undo(); });
    expect(shape()).toEqual(["Uvod.", "#1", "[Slika nije umetnuta]", "Slika 4. Izvoz", "Iza."]);
    await act(async () => { editor.commands.undo(); });
    expect(shape()).toEqual(["Uvod.", "[Slika nije umetnuta]", "Slika 3: Kretanje  cijena", "[Slika nije umetnuta]", "Slika 4. Izvoz", "Iza."]);
    await act(async () => { editor.commands.redo(); editor.commands.redo(); });
    expect(titles()).toEqual(["Kretanje cijena", "Izvoz"]);
    await replays();
  });

  it("leaves in the text what a title cannot hold and what is not this picture's caption", async () => {
    for (const [under, text = under] of [["Slika 1 prikazuje kretanje cijena."], ["Grafikon 1. Cijene"], ['Slika 1. Cijene <a href="https://primjer.invalid/">ovdje</a>', "Slika 1. Cijene ovdje"], ["Slika 1. Udio CO<sub>2</sub>", "Slika 1. Udio CO2"]] as const) {
      await mount();
      await paste(p(img()) + p(under) + p("Kraj"), { "text/rtf": rtf(pict("0a01")) });
      expect(shape()).toEqual(["Uvod.", "#1", text, "Kraj", "Iza."]);
      expect(titles()).toEqual([null]);
      act(() => root!.unmount());
      editor.destroy();
      document.body.innerHTML = "";
    }
    await mount();
    await act(async () => { editor.commands.insertContentAt(10, "Slika 1. Ranije "); editor.commands.setTextSelection(8); });
    await paste(p(img()), { "text/rtf": rtf(pict("0a01")) });
    expect(shape()).toEqual(["Uvod.", "#1", "Slika 1. Ranije Iza."]);
  });

  it.each([
    ["changed", () => editor.commands.insertContentAt(editor.state.doc.content.size - 7, " u Zagrebu"), ["Slika 1. Cijene u Zagrebu"]],
    ["split", () => editor.chain().setTextSelection(editor.state.doc.content.size - 9).splitBlock().run(), ["Slika 1. Cije", "ne"]],
    ["deleted", () => editor.commands.deleteRange({ from: editor.state.doc.content.size - 22, to: editor.state.doc.content.size - 6 }), [""]],
  ] as const)("takes no title from a caption the student %s while the picture was on its way", async (_, change, left) => {
    await mount();
    let release!: (r: UploadResult) => void;
    answer = () => new Promise((resolve) => { release = resolve; });
    await paste(p(img()) + p("Slika 1. Cijene"), { "text/rtf": rtf(pict("0a01")) });
    await act(async () => { change(); });
    await act(async () => { release({ ok: true, value: { attachmentId: id(1), attachmentSha256: "a".repeat(64) } }); });
    await settle();
    expect(shape()).toEqual(["Uvod.", "#1", ...left, "Iza."]);
    expect(titles()).toEqual([null]);
    await replays();
  });

  it("reads a title only from a caption", () => {
    expect(["Slika 1. Cijene", "slika 2.3.\u00a0Izvoz", "Slika 1-2: 2024. godina", "Slika 4 – Karta"].map(captionTitle)).toEqual(["Cijene", "Izvoz", "2024. godina", "Karta"]);
    expect(["Slika 1.", "Slika 1. prikazuje cijene", "Slika 1 Cijene", "Na slici 1. Cijene", `Slika 1. ${"A".repeat(251)}`, null].map(captionTitle)).toEqual(["", "", "", "", "", ""]);
  });

  it("without a network keeps the text and the picture for another try", async () => {
    await mount();
    answer = () => ({ ok: false, reason: "send" });
    await paste(p(`A${img("Graf")}`) + p(img("Karta")), { "text/rtf": rtf(pict("0a01"), pict("0a02")) });
    expect(sent).toHaveLength(1);
    expect(shape()).toEqual(["Uvod.", "A[Slika nije umetnuta – Graf]", "[Slika nije umetnuta – Karta]", "Iza."]);
    expect(document.querySelector('[role="alert"]')!.textContent).toBe(tableImageMessages.failed.send);
    answer = (n) => ({ ok: true, value: { attachmentId: id(n), attachmentSha256: "a".repeat(64) } });
    await click(t.retry);
    expect(shape()).toEqual(["Uvod.", "A", "#2", "#3", "Iza."]);
  });

  it("follows its mark while the student writes, and drops it when the student takes the paste back", async () => {
    await mount();
    let release!: (r: UploadResult) => void;
    answer = () => new Promise((resolve) => { release = resolve; });
    await paste(p(`A${img()}`), { "text/rtf": rtf(pict("0a01")) });
    await act(async () => { editor.commands.insertContentAt(editor.state.doc.content.size - 7, " dalje"); editor.commands.insertContentAt(1, "Novo. "); });
    await act(async () => { release({ ok: true, value: { attachmentId: id(1), attachmentSha256: "a".repeat(64) } }); });
    await settle();
    expect(shape()).toEqual(["Novo. Uvod.", "A", "#1", " dalje", "Iza."]);
    await replays();

    await act(async () => { editor.commands.setTextSelection(3); });
    await paste(p(`B${img()}`), { "text/rtf": rtf(pict("0a01")) });
    await act(async () => { editor.commands.undo(); });
    const before = shape();
    await act(async () => { release({ ok: true, value: { attachmentId: id(2), attachmentSha256: "a".repeat(64) } }); });
    await settle();
    expect(shape()).toEqual(before);
    expect(document.querySelector('[role="alert"]')).toBeNull();
  });

  it("lapses when the text changes and leaves the mark when asked to", async () => {
    await mount();
    await paste(p(img("Graf")));
    await click(t.later);
    expect(offer()).toBeNull();
    expect(shape()).toEqual(["Uvod.", "[Slika nije umetnuta – Graf]", "Iza."]);
    await paste(p(img("Karta")));
    expect(offer()).toContain("Karta");
    await act(async () => { editor.commands.insertContent("x"); });
    expect(offer()).toBeNull();
  });

  it("asks nothing for a picture in a table or a page that is not Word's", async () => {
    await mount();
    await paste(`${p("Tablica")}<table><tr><td>A</td><td>${p(img())}</td></tr><tr><td>1</td><td>2</td></tr></table>`);
    expect(offer()).toBeNull();
    await paste(`<p>Tekst${img()}</p>`);
    expect(offer()).toBeNull();
  });

  it("names the picture without what is not text", async () => {
    await mount();
    await act(async () => { editor.commands.setTextSelection(6); editor.commands.insertInlineFormula("x^2"); editor.commands.setTextSelection(6); });
    await paste(p("Prije") + p(img()) + p("Slika 2. Omjer"));
    expect(offer()).toContain(t.one("Slika 2. Omjer"));
    expect(offer()).not.toContain("\ufffc");
  });

  it("uses no forbidden term", () => {
    for (const text of Object.values(t)) expect(findForbiddenTerms(typeof text === "function" ? String(text("Graf" as never, "Graf")) : text)).toEqual([]);
  });
});
