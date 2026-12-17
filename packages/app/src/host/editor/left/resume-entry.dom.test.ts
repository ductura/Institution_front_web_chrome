// @vitest-environment jsdom
// ED-OGL-5 (sample `entry resume`): "Nastavi gdje si stao/la" at the top of the Rad panel.
import type { Editor } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { cardsKey } from "../assist/work-notes";
import { ResumeEntry } from "./LeftSectionsHost";

const goToHeading = vi.hoisted(() => vi.fn(() => true));
vi.mock("../../../../../editor-core/src/outline/index.ts", async (original) => ({ ...(await original<Record<string, unknown>>()), goToHeading }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const heading = (level: number, text: string, nodeId: string) => ({ type: "heading", attrs: { level, nodeId }, content: [{ type: "text", text }] });
const doc = { type: "doc", content: [heading(1, "Rad", "t"), heading(2, "Uvod", "a"), heading(2, "Rasprava", "b")] };
const fakeEditor = { getJSON: () => doc, isDestroyed: false, isEditable: true } as unknown as Editor;

let host: HTMLDivElement | null = null;
afterEach(() => { host?.remove(); host = null; window.localStorage.clear(); goToHeading.mockClear(); });

async function mount(workId: string, editor: Editor | null) {
  host = document.createElement("div");
  document.body.append(host);
  await act(async () => { createRoot(host!).render(createElement(ResumeEntry, { workId, editor })); });
  return host;
}

describe("ResumeEntry", () => {
  it("shows the chapter the person stopped at and jumps there on click", async () => {
    window.localStorage.setItem(cardsKey("rad-1"), JSON.stringify({ lastChapterId: "b" }));
    const el = await mount("rad-1", fakeEditor);
    const button = el.querySelector<HTMLButtonElement>("[data-entry='resume']")!;
    expect(button.textContent).toContain("Nastavi gdje si stao/la");
    expect(button.textContent).toContain("Rasprava");
    await act(async () => { button.click(); });
    expect(goToHeading).toHaveBeenCalledWith(fakeEditor, "b");
  });

  it("shows nothing without a kept place, with a place that is gone, or without an editor", async () => {
    expect((await mount("rad-2", fakeEditor)).querySelector("[data-entry]")).toBeNull();
    host?.remove();
    window.localStorage.setItem(cardsKey("rad-3"), JSON.stringify({ lastChapterId: "nema" }));
    expect((await mount("rad-3", fakeEditor)).querySelector("[data-entry]")).toBeNull();
    host?.remove();
    window.localStorage.setItem(cardsKey("rad-4"), JSON.stringify({ lastChapterId: "a" }));
    expect((await mount("rad-4", null)).querySelector("[data-entry]")).toBeNull();
  });
});
