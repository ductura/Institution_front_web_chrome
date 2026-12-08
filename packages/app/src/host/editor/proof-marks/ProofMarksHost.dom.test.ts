// @vitest-environment jsdom
// ED-T1: what ProofMarksHost does beyond the first marking (proof-marks.test.ts): reads each source once, only the
// document's valid sources, sources added later, a rejected read, and a clean exit on unmount. Invented data only.
import { Editor } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { announceProofSaved } from "../../../../../../src/components/editor/sources/proofs/proof-saved.ts";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { PROOF_TITLE, proofMarksKey } from "./proof-marks-plugin";

let current: Editor | null = null;
vi.mock("@/components/editor/LocalDocument", () => ({ useLocalEditor: () => current }));
const { ProofMarksHost } = await import("./ProofMarksHost");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const src = (id: string) => ({ id, kind: "book", author: "Autor", title: `Naslov ${id.slice(0, 2)}`, year: "2020" });
const proof = (sourceId: string) => ({ id: "p", page: "3", note: "", imagePath: "x", sourceId });
const has = (sourceId: string) => ({ kind: "ok" as const, proofs: [proof(sourceId)] });
const none = { kind: "ok" as const, proofs: [] };

let root: Root | null = null;
let mount: HTMLDivElement | null = null;
let element: HTMLDivElement | null = null;
afterEach(() => {
  act(() => root?.unmount()); mount?.remove(); element?.remove(); current?.destroy();
  current = null; root = null; mount = null; element = null;
});

async function mountWith(sources: unknown[], cites: string[], list: (id: string) => Promise<unknown>) {
  element = document.createElement("div");
  document.body.append(element);
  current = new Editor({
    element, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: { type: "doc", attrs: { sources }, content: [{ type: "paragraph", content: cites.map((id) => ({ type: "citation", attrs: { sourceId: id } })) }] },
  });
  mount = document.createElement("div");
  document.body.append(mount);
  root = createRoot(mount);
  await act(async () => { root!.render(createElement(ProofMarksHost, { assignmentId: "a-1", deps: { list: list as never } })); });
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return element;
}
const marks = () => element!.querySelectorAll("[data-has-proof]");

describe("ProofMarksHost (behaviour beyond the first marking)", () => {
  it("renders no markup of its own and gives the mark its class and Croatian title", async () => {
    await mountWith([src(A)], [A], async () => has(A));
    expect(mount!.innerHTML).toBe("");
    const mark = marks()[0]!;
    expect(mark.classList.contains("has-proof")).toBe(true);
    expect(mark.getAttribute("title")).toBe(PROOF_TITLE);
    expect(PROOF_TITLE).toBe("Za ovaj izvor postoji potvrda iz izvora");
  });

  it("reads each source of the work once, and does not read when the work has no sources", async () => {
    const list = vi.fn(async (_id: string) => none);
    await mountWith([src(A), src(B)], [A, B], list);
    expect(list.mock.calls.map(([id]) => id).sort()).toEqual([A, B]);
    await act(async () => { current!.commands.insertContentAt(1, "x"); await new Promise((r) => setTimeout(r, 50)); });
    expect(list).toHaveBeenCalledTimes(2);
    act(() => root!.unmount()); root = null;
    mount!.remove(); element!.remove(); current!.destroy();
    const empty = vi.fn(async (_id: string) => none);
    await mountWith([], [], empty);
    expect(empty).not.toHaveBeenCalled();
  });

  it("ignores sources whose id is not a UUID", async () => {
    const list = vi.fn(async (_id: string) => none);
    await mountWith([src("not-a-uuid"), src(A)], [], list);
    expect(list.mock.calls.map(([id]) => id)).toEqual([A]);
  });

  it("asks about a source that is added to the work later, and marks its citation", async () => {
    const list = vi.fn(async (id: string) => (id === B ? has(B) : none));
    await mountWith([src(A)], [A, B], list);
    expect(marks().length).toBe(0);
    await act(async () => {
      current!.view.dispatch(current!.state.tr.setDocAttribute("sources", [src(A), src(B)]));
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(list.mock.calls.map(([id]) => id)).toEqual([A, B]);
    expect(marks().length).toBe(1);
  });

  it("a rejected read leaves no mark and is asked again at the next change", async () => {
    let calls = 0;
    await mountWith([src(A)], [A], async () => { if (++calls === 1) throw new Error("mreža"); return has(A); });
    expect(marks().length).toBe(0);
    await act(async () => { current!.commands.insertContentAt(1, "x"); await new Promise((r) => setTimeout(r, 50)); });
    expect(calls).toBe(2);
    expect(marks().length).toBe(1);
  });

  it("a saved proof is told once: a second announcement changes nothing", async () => {
    await mountWith([src(A)], [A], async () => none);
    await act(async () => { announceProofSaved(A); });
    expect(marks().length).toBe(1);
    await act(async () => { announceProofSaved(A); });
    expect(marks().length).toBe(1);
  });

  it("on unmount it takes its plugin away: no marks, and later announcements are not heard", async () => {
    const el = await mountWith([src(A)], [A], async () => has(A));
    expect(marks().length).toBe(1);
    expect(proofMarksKey.getState(current!.state)).toBeDefined();
    await act(async () => { root!.unmount(); });
    root = null;
    expect(marks().length).toBe(0);
    expect(el.querySelector(".has-proof")).toBeNull();
    expect(proofMarksKey.getState(current!.state)).toBeUndefined();
    expect(() => announceProofSaved(A)).not.toThrow();
  });
});
