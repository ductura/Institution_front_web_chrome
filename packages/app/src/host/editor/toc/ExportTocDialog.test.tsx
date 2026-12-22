// @vitest-environment jsdom
// ED-OGL-24: "Sadržaj pri izvozu" lists the headings the export will carry (with the numbers of the one chapter projection),
// a row jumps to its heading, and nothing opens without a host that has an editor.
import { Editor } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { ChapterNumbers, ChapterMove } from "../../../../../editor-core/src/outline/index.ts";
import { createEditorExtensions, NODE_ID_ATTRIBUTE } from "../../../../../editor-core/src/editor/schema";
import { ExportTocDialog, exportTocLine } from "./ExportTocDialog";
import { requestTocExport } from "./toc-export-request";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has no <dialog> methods.
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const doc = (blocks: ReadonlyArray<readonly [1 | "p", string]>) => ({
  type: "doc",
  content: blocks.map(([kind, text], i) => ({
    type: kind === "p" ? "paragraph" : "heading",
    attrs: kind === "p" ? { [NODE_ID_ATTRIBUTE]: ID(i + 1) } : { [NODE_ID_ATTRIBUTE]: ID(i + 1), level: kind },
    ...(text === "" ? {} : { content: [{ type: "text", text }] }),
  })),
});

let host: HTMLDivElement | null = null;
let root: Root | null = null;
let editor: Editor | null = null;
afterEach(() => { act(() => { root?.unmount(); }); host?.remove(); editor?.destroy(); host = null; root = null; editor = null; });

const mount = async (content: ReturnType<typeof doc>, withEditor = true) => {
  editor = new Editor({ element: document.createElement("div"), extensions: [...createEditorExtensions(), ChapterNumbers, ChapterMove], content });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(ExportTocDialog, { editor: withEditor ? (editor as never) : null })); });
};
const rows = () => Array.from(document.querySelectorAll("dialog button")).map((b) => b.textContent ?? "").filter((x) => !x.startsWith("Zatvori"));

describe("exportTocLine", () => {
  it("puts the number before the title and names an empty heading", () => {
    expect(exportTocLine("1.2", " Uvod ")).toBe("1.2 Uvod ".trimEnd().replace("Uvod ", "Uvod"));
    expect(exportTocLine("3", "  ")).toBe("3 Bez naslova");
  });
});

describe("ExportTocDialog", () => {
  it("is not taken without a host or without an editor", async () => {
    expect(requestTocExport()).toBe(false);
    await mount(doc([[1, "Uvod"]]), false);
    expect(requestTocExport()).toBe(false);
    expect(document.querySelector("dialog")).toBeNull();
  });

  it("lists every heading with the note, and a row jumps and closes", async () => {
    await mount(doc([[1, "Uvod"], ["p", "Tekst."], [1, "Rasprava"], ["p", "Drugi tekst."]]));
    expect(requestTocExport()).toBe(true);
    await act(async () => {});
    const dialog = document.querySelector("dialog")!;
    expect(dialog.textContent).toContain("Sadržaj pri izvozu");
    expect(dialog.textContent).toContain("Statični popis naslova ažurira se pri svakom izvozu.");
    const found = rows();
    expect(found.some((r) => r.includes("Uvod"))).toBe(true);
    expect(found.some((r) => r.includes("Rasprava"))).toBe(true);
    const second = Array.from(dialog.querySelectorAll("button")).find((b) => b.textContent?.includes("Rasprava"))!;
    await act(async () => { second.click(); });
    expect(document.querySelector("dialog")).toBeNull();
    expect(editor!.state.selection.from).toBeGreaterThan(6);
  });

  it("says so when the work has no headings, and follows a heading typed meanwhile", async () => {
    await mount(doc([["p", "Samo tekst."]]));
    requestTocExport();
    await act(async () => {});
    expect(document.querySelector("dialog")!.textContent).toContain("Rad još nema naslova.");
    await act(async () => { editor!.commands.insertContentAt(0, { type: "heading", attrs: { [NODE_ID_ATTRIBUTE]: ID(99), level: 1 }, content: [{ type: "text", text: "Novi" }] }); });
    expect(rows().some((r) => r.includes("Novi"))).toBe(true);
  });
});
