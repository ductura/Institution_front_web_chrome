// @vitest-environment jsdom
import type { Editor } from "@tiptap/core";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

const calls = vi.hoisted(() => [] as string[]);
vi.mock("@/components/editor/layout-prefs/open-panel", () => ({ closeDrawer: () => calls.push("close") }));
vi.mock("@/components/editor/crossref/jump-trail", () => ({ jumpTo: (_: unknown, pos: number) => calls.push(`jump ${pos}`) }));
vi.mock("./small-step", () => ({ smallSteps: () => [{ text: "Spomeni sliku u tekstu.", pos: 7 }] }));

import SmallStepCard from "./SmallStepCard";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("closes the drawer that covers the text before it shows the place", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    const editor = { state: { doc: null } } as unknown as Editor;
    await act(async () => { root.render(<SmallStepCard editor={editor} input={{ chapterId: "a", words: 1, holes: 0 }} />); });
    await act(async () => { host.querySelector("button")!.click(); });
    expect(calls).toEqual(["close", "jump 7"]);
  } finally {
    await act(async () => { root.unmount(); });
  }
});
