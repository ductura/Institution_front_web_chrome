// @vitest-environment jsdom
// ED-CIJELI (C-42): only the citation of a source that has a proof carries `has-proof`.
import { Editor } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { announceProofRemoved, announceProofSaved } from "../../../../../../src/components/editor/sources/proofs/proof-saved.ts";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";

let current: Editor | null = null;
vi.mock("@/components/editor/LocalDocument", () => ({ useLocalEditor: () => current }));
const { ProofMarksHost } = await import("./ProofMarksHost");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
let root: Root | null = null;
let mount: HTMLDivElement | null = null;
afterEach(() => { act(() => root?.unmount()); mount?.remove(); current?.destroy(); current = null; root = null; mount = null; });

describe("ProofMarksHost", () => {
  it("marks the citation of the source with a proof and no other", async () => {
    const element = document.createElement("div");
    document.body.append(element);
    const src = (id: string) => ({ id, kind: "book", author: "Autor", title: `Naslov ${id.slice(0, 2)}`, year: "2020" });
    current = new Editor({
      element, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
      content: { type: "doc", attrs: { sources: [src(A), src(B)] }, content: [{ type: "paragraph", content: [
        { type: "citation", attrs: { sourceId: A } }, { type: "text", text: " i " }, { type: "citation", attrs: { sourceId: B } },
      ] }] },
    });
    mount = document.createElement("div");
    document.body.append(mount);
    root = createRoot(mount);
    const list = async (id: string) => ({ kind: "ok" as const, proofs: id === A ? [{ id: "p", page: "3", note: "", imagePath: "x", sourceId: A }] : [] });
    await act(async () => { root!.render(createElement(ProofMarksHost, { assignmentId: "a-1", deps: { list: list as never } })); });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    const marked = element.querySelectorAll("[data-has-proof]");
    expect(marked.length).toBe(1);
    expect(marked[0]!.getAttribute("title")).toContain("potvrda");
  });

  async function mountWith(list: (id: string) => Promise<unknown>) {
    const element = document.createElement("div");
    document.body.append(element);
    current = new Editor({
      element, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
      content: { type: "doc", attrs: { sources: [{ id: A, kind: "book", author: "Autor", title: "Naslov", year: "2020" }] }, content: [{ type: "paragraph", content: [
        { type: "citation", attrs: { sourceId: A } },
      ] }] },
    });
    mount = document.createElement("div");
    document.body.append(mount);
    root = createRoot(mount);
    await act(async () => { root!.render(createElement(ProofMarksHost, { assignmentId: "a-1", deps: { list: list as never } })); });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    return element;
  }

  it("a proof saved for a source without proofs marks its citation at once", async () => {
    const element = await mountWith(async () => ({ kind: "ok" as const, proofs: [] }));
    expect(element.querySelectorAll("[data-has-proof]").length).toBe(0);
    await act(async () => { announceProofSaved(A); });
    expect(element.querySelectorAll("[data-has-proof]").length).toBe(1);
  });

  it("a failed read is not remembered: it is asked again at the next change", async () => {
    let calls = 0;
    const element = await mountWith(async () => (++calls === 1
      ? { kind: "unavailable" as const }
      : { kind: "ok" as const, proofs: [{ id: "p", page: "1", note: "", imagePath: "x", sourceId: A }] }));
    expect(element.querySelectorAll("[data-has-proof]").length).toBe(0);
    await act(async () => { current!.commands.insertContentAt(1, "x"); });
    // A lone change is read after the frame that draws it (jsdom's frame is ~16 ms) and the task after it.
    // Waits for that read instead of a fixed 50 ms, which a loaded worker can overrun (WEB-TEST-BRZINA).
    await act(async () => { await vi.waitFor(() => expect(calls).toBe(2), { timeout: 2000, interval: 10 }); });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(calls).toBe(2);
    expect(element.querySelectorAll("[data-has-proof]").length).toBe(1);
  });

  // Review thread on WEB#1482: removing the last proof of a source drops its mark; a proof left keeps it.
  it("a removed proof is asked again: the mark goes with the last proof and stays while one is left", async () => {
    let left = 1;
    const element = await mountWith(async () => ({ kind: "ok" as const,
      proofs: left > 0 ? [{ id: "p", page: "1", note: "", imagePath: "x", sourceId: A }] : [] }));
    expect(element.querySelectorAll("[data-has-proof]").length).toBe(1);
    await act(async () => { announceProofRemoved(A); await new Promise((r) => setTimeout(r, 0)); });
    expect(element.querySelectorAll("[data-has-proof]").length).toBe(1);
    left = 0;
    await act(async () => { announceProofRemoved(A); await new Promise((r) => setTimeout(r, 0)); });
    expect(element.querySelectorAll("[data-has-proof]").length).toBe(0);
  });
});
