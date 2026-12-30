// @vitest-environment jsdom
import { getSchema } from "@tiptap/core";
import { act, createElement, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { createEditorExtensionsV2 } from "@/editor";
import { RequirementsCheck } from "./RequirementsCheck";
import type { RulesRead } from "../../format-check/format-rules-port";

const session = vi.hoisted(() => ({ editor: null as object | null, signedOut: false }));
vi.mock("../../../../../../../src/components/editor/LocalDocument.tsx", () => ({
  useLocalEditorIfAny: () => session.editor,
  useLocalSignedOutIfAny: () => session.signedOut,
}));

const schema = getSchema(createEditorExtensionsV2());
const documentOf = (text: string) => schema.nodeFromJSON({ type: "doc", attrs: { sources: [] }, content: [
  { type: "paragraph", content: [{ type: "text", text }] },
] });
const ready: RulesRead = { kind: "ready", faculty: null, rules: {
  wordMin: 2, wordMax: 4, minSources: 0, requiredSections: ["Uvod"], citationStyle: "fpzg", font: null, size: null, spacing: null,
} };

it("compares only student checks of this open work under the same rules", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  const root = createRoot(host);
  const render = (format: RulesRead) => act(async () => {
    root.render(createElement(StrictMode, null, createElement(RequirementsCheck, { format })));
  });
  const progress = () => host.querySelector("[data-check-progress]")?.textContent;
  const editor = { state: { doc: documentOf("Jedna") } };
  session.editor = editor;
  try {
    await render(ready);
    await render({ ...ready });
    expect(progress()).toBeUndefined();
    editor.state.doc = documentOf("Jedna dvije tri četiri pet");
    await act(async () => { host.querySelector("button")!.click(); });
    expect(progress()).toContain("riješeno 1, ostalo 1, novo 1");
    await act(async () => { root.render(null); });
    editor.state.doc = documentOf("Dvije riječi");
    await render(ready);
    expect(progress()).toContain("riješeno 1, ostalo 1, novo 0");
    await render({ ...ready, rules: { ...ready.rules, wordMin: 1 } });
    expect(progress()).toBeUndefined();
    session.editor = { ...editor };
    await render(ready);
    expect(progress()).toBeUndefined();
    session.signedOut = true;
    await render(ready);
    expect(host.textContent).toBe("");
  } finally {
    await act(async () => { root.unmount(); });
    vi.unstubAllGlobals();
  }
});
