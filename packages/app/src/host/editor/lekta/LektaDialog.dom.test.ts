// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { derivePageFormat } from "@/components/editor/pages/page-format";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import type { CommitFix } from "../fix-checkpoint/fix-checkpoint";
import type { RulesRead } from "../format-check/format-rules-port";
import { LektaDialog } from "./LektaDialog";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };

const read: RulesRead = {
  kind: "ready",
  rules: { wordMin: null, wordMax: null, minSources: 0, requiredSections: ["Uvod"], citationStyle: "fpzg",
    font: null, size: null, spacing: null },
  faculty: { profileId: "demo", packageVersion: "1.0.0", citationStyle: "fpzg",
    rules: [{ ruleId: "demo--justify", label: "Obostrano", value: true, category: "format", status: "verified" }] },
};
const format = derivePageFormat({});
let root: Root;
let host: HTMLElement;
let editor: Editor;

beforeEach(() => {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  editor = new Editor({
    element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV5(),
    content: { type: "doc", content: [
      { type: "paragraph", attrs: { nodeId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1" }, content: [{ type: "text", text: "Uvod" }] },
      { type: "paragraph", attrs: { nodeId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2", align: "center" },
        content: [{ type: "text", text: "Ogledni tekst." }] },
    ] },
  });
});
afterEach(() => { act(() => root.unmount()); editor.destroy(); host.remove(); });

function render(commitFix?: CommitFix, rules: RulesRead = read, writable = true) {
  act(() => root.render(createElement(LektaDialog, { editor, format, read: rules, writable, commitFix, onClose: () => {} })));
}

const button = (key: string) => host.querySelector<HTMLButtonElement>(`[data-lekta="${key}"]`)!;

function waitForPoint() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => { resolve = done; });
  return { promise, resolve };
}

it.each(["heading", "justify"])("passes the %s transaction to the writer once and keeps Undo", async (kind) => {
  const before = editor.state.doc;
  const { promise, resolve } = waitForPoint();
  const commitFix = vi.fn<CommitFix>(async (transaction, current) => {
    editor.setEditable(false, false);
    await promise;
    expect(current()).toBe(true);
    editor.view.dispatch(transaction);
    editor.setEditable(true, false);
    return { applied: true, message: "Provjerite stanje spremanja." };
  });
  render(commitFix);
  act(() => button("check").click());
  act(() => { button(kind).click(); button(kind).click(); });
  expect(commitFix).toHaveBeenCalledTimes(1);
  expect(button(kind).disabled).toBe(true);
  expect(editor.state.doc).toBe(before);
  render(commitFix, read, false);
  await act(async () => { resolve(); await promise; });
  expect(host.querySelector('[role="status"]')?.textContent).toBe("Provjerite stanje spremanja.");
  if (kind === "heading") expect(editor.state.doc.child(0).type.name).toBe("heading");
  else expect(editor.state.doc.child(1).attrs.align).toBe("justify");
  act(() => { expect(editor.commands.undo()).toBe(true); });
  expect(editor.state.doc.eq(before)).toBe(true);
});

it.each(["rules change", "leaving the check"])("invalidates a pending fix after %s", async (change) => {
  const before = editor.state.doc;
  const { promise, resolve } = waitForPoint();
  const commitFix = vi.fn<CommitFix>(async (_transaction, current) => {
    expect(current()).toBe(true);
    await promise;
    expect(current()).toBe(false);
    return { applied: false, message: "Ispravak nije primijenjen." };
  });
  render(commitFix);
  act(() => button("check").click());
  act(() => button("heading").click());
  if (change === "rules change") render(commitFix, { kind: "unavailable" });
  else act(() => host.querySelector<HTMLButtonElement>('button[aria-label="Natrag"]')!.click());
  await act(async () => { resolve(); await promise; });
  expect(editor.state.doc).toBe(before);
  expect(host.querySelector('[role="status"]')?.textContent).toBe(change === "rules change" ? "Ispravak nije primijenjen." : undefined);
});

it("applies directly in a standalone panel", () => {
  render();
  act(() => button("check").click());
  act(() => button("heading").click());
  expect(editor.state.doc.child(0).type.name).toBe("heading");
  expect(host.querySelector('[role="status"]')?.textContent).toContain("Promjenu možeš poništiti");
});
