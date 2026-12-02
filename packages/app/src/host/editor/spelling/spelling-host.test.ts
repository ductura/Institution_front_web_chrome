// @vitest-environment jsdom
// ED-CIJELI (spell.js): the host puts the wavy underline on a running editor, answers the Prikaz requests and
// stays quiet when the dictionary cannot load. The dictionary load is faked; the engine itself is tested beside it.
import { Editor, type JSONContent } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { hitsOf, spellingKey } from "@/components/editor/spelling/plugin";
import { requestSpellingNext, requestSpellingToggle, SPELLING_STATE_CHANGED } from "./spelling-request";

let current: Editor | null = null;
let loader: () => Promise<{ correct(w: string): boolean; suggest(w: string): string[] }> =
  async () => ({ correct: (w) => w !== "pogrijeska", suggest: () => ["pogreška"] });
vi.mock("@/components/editor/LocalDocument", () => ({ useLocalEditor: () => current }));
vi.mock("@/components/editor/spelling/engine", () => ({ loadHrSpeller: () => loader() }));
const toasts: string[] = [];
vi.mock("../../student/toast/StudentToasts", () => ({ useStudentToast: () => (text: string) => { toasts.push(text); } }));
const { SpellingHost } = await import("./SpellingHost");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
const rects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} });
Range.prototype.getClientRects = rects as never;
Range.prototype.getBoundingClientRect = (() => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 })) as never;
Element.prototype.getClientRects = rects as never;

let root: Root | null = null;
let mount: HTMLDivElement | null = null;
afterEach(() => {
  act(() => root?.unmount()); mount?.remove(); current?.destroy();
  current = null; root = null; mount = null; toasts.length = 0; localStorage.clear();
});

const doc: JSONContent = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Ovo je pogrijeska u tekstu." }] }] };
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

async function render() {
  const element = document.createElement("div");
  document.body.append(element);
  current = new Editor({ element, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(), content: doc });
  mount = document.createElement("div");
  document.body.append(mount);
  root = createRoot(mount);
  await act(async () => { root!.render(createElement(SpellingHost, { workId: "w-1" })); });
  await settle();
}

describe("SpellingHost", () => {
  it("registers the underline on the running editor and marks the unknown word", async () => {
    await render();
    expect(spellingKey.getState(current!.state)).toBeDefined();
    expect(hitsOf(current!.state).map((h) => h.word)).toEqual(["pogrijeska"]);
    expect(current!.view.dom.querySelector("[data-spell]")?.textContent).toBe("pogrijeska");
  });

  it("removes the plugin when the host goes away", async () => {
    await render();
    act(() => root!.unmount());
    root = null;
    expect(spellingKey.getState(current!.state)).toBeUndefined();
  });

  it("switches the check off and on again from the Prikaz request, with the prototype's toasts", async () => {
    await render();
    const states: string[] = [];
    document.addEventListener(SPELLING_STATE_CHANGED, (e) => states.push((e as CustomEvent<{ status: string }>).detail.status));
    expect(requestSpellingToggle()).toBe(true);
    await settle();
    expect(toasts.at(-1)).toBe("Pravopis je isključen.");
    expect(hitsOf(current!.state)).toHaveLength(0);
    expect(states).toContain("off");
    requestSpellingToggle();
    await settle();
    expect(hitsOf(current!.state)).toHaveLength(1);
  });

  it("jumps to the next marked word and says where it is", async () => {
    await render();
    expect(requestSpellingNext()).toBe(true);
    expect(toasts.at(-1)).toBe("Pravopis: 1 od 1, „pogrijeska”");
    const { from, to } = current!.state.selection;
    expect(current!.state.doc.textBetween(from, to)).toBe("pogrijeska");
  });

  it("says once that the dictionary could not be loaded and leaves the text unmarked", async () => {
    loader = async () => { throw new Error("no dictionary"); };
    await render();
    expect(toasts).toEqual(["Pravopis se nije mogao učitati u ovom prikazu."]);
    expect(hitsOf(current!.state)).toHaveLength(0);
    loader = async () => ({ correct: (w) => w !== "pogrijeska", suggest: () => ["pogreška"] });
  });

  it("takes no request when no work is open", () => {
    expect(requestSpellingToggle()).toBe(false);
    expect(requestSpellingNext()).toBe(false);
  });
});
