// @vitest-environment jsdom
// ED-OGL-3a: the host answers the palette's requests with the sample's dialogs, on the real editor and work data.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";
import { requestSampleA } from "../../../../../../src/components/editor/commands/sample-a-request.ts";
import { sampleAHr } from "../../../../../../src/components/editor/commands/sample-a.messages.hr.ts";
import { offerToolbarAction } from "../toolbar/palette-request";
import { dueLine, OrderDialog, SampleADialogsHost, StyleDialog } from "./SampleADialogs";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

let root: Root | null = null;
const host = document.createElement("div");
document.body.append(host);
afterEach(() => { act(() => root?.unmount()); root = null; host.replaceChildren(); document.body.querySelectorAll("dialog,[role=dialog]").forEach((n) => n.remove()); });

const facts = { title: "Moj rad", author: "Ana Probna", kind: "Seminarski rad", course: "Uvod u pisanje", institution: "Probni fakultet", dueAt: "2027-01-12T10:00:00.000Z" };
const mount = (node: React.ReactNode) => { root = createRoot(host); act(() => root!.render(node)); };
const bodyText = () => document.body.textContent ?? "";

const id = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa0${n}`;
const heading = (n: number, text: string) => ({ type: "heading", attrs: { level: 1, nodeId: id(n) }, content: [{ type: "text", text }] });
const para = (n: number) => ({ type: "paragraph", attrs: { nodeId: id(n + 5) }, content: [{ type: "text", text: "Tekst." }] });
const editorOf = () => new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV2(), editable: true,
  content: { type: "doc", content: [heading(1, "Uvod"), para(1), heading(2, "Zakljucak"), para(2)] } });

describe("Sample A dialogs", () => {
  it("opens Podaci o radu from the palette request with the work's real facts", () => {
    mount(<SampleADialogsHost facts={facts} />);
    act(() => { expect(requestSampleA("facts")).toBe(true); });
    const text = bodyText();
    for (const part of ["Podaci o radu", "Moj rad", "Ana Probna", "Seminarski rad", "Probni fakultet", "Uvod u pisanje", "Povijest rada"]) expect(text).toContain(part);
    expect(text).toContain(dueLine(facts.dueAt)!);
  });

  it("opens Što vidi mentor? and never says the work is made up", () => {
    mount(<SampleADialogsHost facts={facts} />);
    act(() => { requestSampleA("visibility"); });
    expect(bodyText()).toContain("Zajedničko");
    expect(bodyText()).toContain("Osobno");
    expect(JSON.stringify(sampleAHr)).not.toMatch(new RegExp(["·|izmi", "šljen"].join(""), "i"));
  });

  it("takes no request once unmounted", () => {
    mount(<SampleADialogsHost facts={facts} />);
    act(() => root!.unmount());
    root = null;
    expect(requestSampleA("order")).toBe(false);
  });

  it("moves a chapter down in the real document from Redoslijed poglavlja", () => {
    const editor = editorOf();
    mount(<OrderDialog editor={editor} onClose={() => undefined} />);
    const down = document.body.querySelector<HTMLButtonElement>(`button[aria-label="${sampleAHr.order.down}: Uvod"]`)!;
    expect(down.disabled).toBe(false);
    act(() => down.click());
    const titles: string[] = [];
    editor.state.doc.forEach((node) => { if (node.type.name === "heading") titles.push(node.textContent); });
    expect(titles).toEqual(["Zakljucak", "Uvod"]);
    editor.destroy();
  });

  it("applies a block style from Stil odlomka to the paragraph at the cursor", () => {
    const editor = editorOf();
    editor.commands.setTextSelection(editor.state.doc.child(0).nodeSize + 2);
    mount(<StyleDialog editor={editor} onClose={() => undefined} />);
    const sub = [...document.body.querySelectorAll("button")].find((b) => b.textContent === sampleAHr.style.chapter)!;
    act(() => sub.click());
    expect(editor.state.doc.child(1).type.name).toBe("heading");
    expect(editor.state.doc.child(1).attrs.level).toBe(2);
    editor.destroy();
  });

  it("previews the next style and its shortcut without changing the text or selection", () => {
    const editor = editorOf();
    editor.commands.setTextSelection(2);
    const before = editor.state;
    mount(<StyleDialog editor={editor} onClose={() => undefined} />);
    const group = document.body.querySelector(`[role="group"][aria-label="${sampleAHr.style.blocks}"]`)!;
    const active = group.querySelector<HTMLButtonElement>('button[aria-current="true"]')!;
    expect(active.textContent).toBe(sampleAHr.style.workTitle);
    act(() => { active.focus(); });
    act(() => { active.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); });
    expect(document.activeElement?.textContent).toBe(sampleAHr.style.chapter);
    expect(document.activeElement?.getAttribute("aria-keyshortcuts")).toMatch(/Alt\+2$/u);
    expect(bodyText()).toContain(sampleAHr.style.help.heading2);
    expect(group.querySelector('[aria-current="true"]')).toBe(active);
    expect(editor.state.doc.eq(before.doc)).toBe(true);
    expect(editor.state.selection.eq(before.selection)).toBe(true);
    editor.destroy();
  });

  it("does not claim a uniform style across a heading and a paragraph", () => {
    const editor = editorOf();
    editor.commands.setTextSelection({ from: 2, to: editor.state.doc.child(0).nodeSize + 2 });
    mount(<StyleDialog editor={editor} onClose={() => undefined} />);
    expect(document.body.querySelector('button[aria-current="true"]')).toBeNull();
    editor.destroy();
  });

  it("never applies a style if the work becomes locked while the picker is open", () => {
    const editor = editorOf();
    const before = editor.state.doc;
    mount(<StyleDialog editor={editor} onClose={() => undefined} />);
    editor.setEditable(false);
    const choice = [...document.body.querySelectorAll("button")].find((b) => b.textContent === sampleAHr.style.chapter)!;
    act(() => choice.click());
    expect(editor.state.doc.eq(before)).toBe(true);
    editor.destroy();
  });

  it("draws the Tekst group as the sample's card grid, without a note or a Zatvori button (ED-OGL-12)", () => {
    const editor = editorOf();
    const offered = ["marker", "link", "caseMenu"].map((name) => offerToolbarAction(name as "marker" | "link" | "caseMenu"));
    const asked: string[] = [];
    const listen = (event: Event) => { asked.push((event as CustomEvent<string>).detail); event.preventDefault(); };
    document.addEventListener("ductura:toolbar-palette-request", listen);
    let closed = 0;
    mount(<StyleDialog editor={editor} onClose={() => { closed += 1; }} />);
    const grids = document.body.querySelectorAll("dialog [class*=commands], [role=dialog] [class*=commands]");
    expect(grids).toHaveLength(2);
    const tools = [...grids[1]!.querySelectorAll("button")].map((b) => b.textContent);
    for (const name of [sampleAHr.style.bold, sampleAHr.style.italic, sampleAHr.style.marker, sampleAHr.style.clean, sampleAHr.style.list,
      sampleAHr.style.link, sampleAHr.style.transform]) expect(tools).toContain(name);
    expect(bodyText()).not.toContain("Promjena vrijedi");
    expect([...document.body.querySelectorAll("button")].some((b) => b.textContent === "Zatvori")).toBe(false);
    act(() => [...grids[1]!.querySelectorAll("button")].find((b) => b.textContent === sampleAHr.style.transform)!.click());
    expect(closed).toBe(1);
    expect(asked).toEqual(["caseMenu"]);
    document.removeEventListener("ductura:toolbar-palette-request", listen);
    offered.forEach((withdraw) => withdraw());
    editor.destroy();
  });

  it("leaves out the toolbar's dialogs when no toolbar answers them", () => {
    const editor = editorOf();
    mount(<StyleDialog editor={editor} onClose={() => undefined} />);
    const text = bodyText();
    expect(text).not.toContain(sampleAHr.style.marker);
    expect(text).not.toContain(sampleAHr.style.link);
    expect(text).toContain(sampleAHr.style.clean);
    editor.destroy();
  });

  it("formats the deadline only when the server gave one", () => {
    expect(dueLine(null)).toBeNull();
    expect(dueLine("nije datum")).toBeNull();
  });
});
