// @vitest-environment jsdom
// R-190: the citation window offers a purpose only when the server takes it, chooses none by itself, and writes
// the chosen one on the citation. A real v5 editor and invented sources only.
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { insertCitation, citationRange } from "@/components/editor/citations/citation-document";
import { canonicalToTiptapV5 } from "../../../../../editor-core/src/editor/interop-v4";
import { createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import type { CanonicalDocumentV5 } from "../../../../../editor-core/src/document/document/schema";
import { CiteWindow } from "./CiteWindow";
import { forgetPurposeAnswer, takesPurpose } from "./purpose-accepted";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };

const SOURCE = { id: "22222222-2222-4222-8222-000000000001", type: "book", title: "Ogledna knjiga" };
const DOC = { schemaVersion: 5, sources: [SOURCE], nodes: [{ type: "paragraph", id: "33333333-3333-4333-8333-333333333333", children: [{ type: "text", text: "Uvod ", marks: [] }] }] };

let root: Root | null = null;
let editor: Editor | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; editor?.destroy(); editor = null; document.body.innerHTML = ""; vi.unstubAllGlobals(); forgetPurposeAnswer(); });

async function show(apiVersion: string | null, onInsert = vi.fn(() => true)) {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ status: "ok", ...(apiVersion && { apiVersion }) }), { status: 200, headers: { "content-type": "application/json" } })));
  editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV5(), content: canonicalToTiptapV5(DOC as unknown as CanonicalDocumentV5) as object });
  editor.commands.setTextSelection(6);
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const choices = [{ id: SOURCE.id, label: "Oglednić, 2020", description: SOURCE.title }];
  await act(async () => {
    root!.render(h(CiteWindow, { editor: editor!, range: citationRange(editor!.state), sources: choices, recent: [], onClose: () => {}, onNewSource: () => {}, onImport: () => {}, onInsert }));
  });
  await act(async () => { [...document.querySelectorAll("button")].find((b) => b.textContent?.includes(SOURCE.title))!.click(); });
  await act(async () => { for (let i = 0; i < 4; i += 1) await new Promise((r) => setTimeout(r, 0)); });
  return { onInsert, select: () => document.querySelector("select"), submit: () => act(async () => { document.querySelector<HTMLButtonElement>('button[type="submit"]')!.click(); }) };
}

describe("the purpose of a citation in the window (R-190)", () => {
  it("is offered with no value chosen, and an untouched one writes nothing", async () => {
    const { select, submit, onInsert } = await show("1.524.0");
    expect(select()!.value).toBe("");
    await submit();
    expect(onInsert).toHaveBeenCalledWith(expect.anything(), "", "", undefined, undefined);
  });

  it("hands on the chosen purpose", async () => {
    const { select, submit, onInsert } = await show("2.0.0");
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select(), "dispute");
      select()!.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await submit();
    expect(onInsert).toHaveBeenCalledWith(expect.anything(), "", "", "dispute", undefined);
  });

  it.each(["1.523.9", null])("is not offered by a server that would refuse it (%s)", async (apiVersion) => {
    expect((await show(apiVersion)).select()).toBeNull();
  });

  it("reads versions by number, not by text", () => {
    expect([takesPurpose("1.1000.0"), takesPurpose("1.52.0"), takesPurpose("novo"), takesPurpose(undefined)]).toEqual([true, false, false, false]);
  });

  it("writes the purpose on the citation, and none without a choice", async () => {
    await show("1.524.0");
    const range = () => citationRange(editor!.state)!;
    const attrs = (purpose?: "method") => insertCitation(editor!.state, range(), SOURCE.id, "", "", false, purpose)!.doc.firstChild!.child(1).attrs;
    expect(attrs("method").purpose).toBe("method");
    expect(attrs().purpose).toBeNull();
  });
});
