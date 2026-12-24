// @vitest-environment jsdom
// ED-CIJELI (decision 16): the banner counts [?] and [izvor], jumps to the first, and hides when nothing is left.
import { Editor } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { holePositions, placesWord } from "./holes";

let current: Editor | null = null;
vi.mock("@/components/editor/LocalDocument", () => ({ useLocalEditor: () => current }));
const { HolesBanner } = await import("./HolesBanner");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const rects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} });
Range.prototype.getClientRects = rects as never;
Range.prototype.getBoundingClientRect = (() => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 })) as never;
Element.prototype.getClientRects = rects as never;
let root: Root | null = null;
let mount: HTMLDivElement | null = null;
afterEach(() => { act(() => root?.unmount()); mount?.remove(); current?.destroy(); current = null; root = null; mount = null; });

async function render(text: string, editable = true) {
  const element = document.createElement("div");
  document.body.append(element);
  // Tiptap emits "create" from a real setTimeout(0). Wait for it here, before any fake clock, so it can never land
  // between a later edit and the banner's first count (that made "1 mjesto" read "3 mjesta" under CI load).
  let created!: () => void;
  const createdEvent = new Promise<void>((done) => { created = done; });
  current = new Editor({
    element, editable, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] },
    onCreate: () => created(),
  });
  await createdEvent;
  mount = document.createElement("div");
  document.body.append(mount);
  root = createRoot(mount);
  await act(async () => { root!.render(createElement(HolesBanner)); });
}

describe("HolesBanner", () => {
  it("counts holes, jumps to the first one and updates after an edit", async () => {
    await render("Uvod [?] i drugo [izvor] te [ostalo].");
    expect(mount!.textContent).toContain("2 mjesta s oznakom [?] ili [izvor]. Ne zaustavljaju predaju.");
    const button = mount!.querySelector("button")!;
    await act(async () => { button.click(); });
    expect(current!.state.selection.from).toBe(holePositions(current!.state.doc)[0]);
    await act(async () => { current!.commands.setContent("Sve riješeno."); });
    await act(async () => { await new Promise((done) => setTimeout(done, 50)); });
    expect(mount!.querySelector("[data-holes-banner]")).toBeNull();
  });

  it("settles to the right count after a burst of edits (PERF-4, PERF-9: never inside the edit, then once per pause)", async () => {
    await render("Samo [?] ovdje.");
    // Deterministic guard: tiptap's own deferred "create" has already run, so no real timer is left to fire later.
    expect(current!.isInitialized).toBe(true);
    expect(mount!.textContent).toContain("1 mjesto s oznakom [?] ili [izvor]. Ne zaustavlja predaju.");
    vi.useFakeTimers();
    try {
      // A lone edit is counted after the frame that draws it, not inside the edit.
      await act(async () => { current!.commands.setContent("Jedno [?] i [?] i [izvor]."); });
      expect(mount!.textContent).toContain("1 mjesto");
      await act(async () => { vi.advanceTimersByTime(20); });
      expect(mount!.textContent).toContain("3 mjesta");
      // An edit close behind it (typing) waits for the pause.
      await act(async () => { current!.commands.setContent("Dva [?] i [?]."); });
      await act(async () => { vi.advanceTimersByTime(20); });
      expect(mount!.textContent).toContain("3 mjesta");
      await act(async () => { vi.advanceTimersByTime(300); });
      expect(mount!.textContent).toContain("2 mjesta");
    } finally { vi.useRealTimers(); }
  });

  it("says mjesto for one and hides for a work that cannot be edited", async () => {
    expect(placesWord(1)).toBe("mjesto");
    expect(placesWord(5)).toBe("mjesta");
    await render("Samo [?] ovdje.", false);
    expect(mount!.querySelector("[data-holes-banner]")).toBeNull();
  });
});
