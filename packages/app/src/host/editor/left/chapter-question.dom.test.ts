// @vitest-environment jsdom
// EF-100: each chapter keeps its own question on this device; the document is not touched. All text is invented.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { isPersonalNote } from "../../../../../../src/client/device-forget";
import { ChapterQuestion } from "./ChapterQuestion";
import { storageKey } from "./left-model";
import { leftHr } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("../../../../../../src/components/editor/LocalDocument.tsx", () => ({ useLocalEditor: () => null }));
vi.mock("./use-left", async (original) => ({ ...(await original<typeof import("./use-left")>()), useEditorRead: () => true }));

describe("ChapterQuestion", () => {
  let root: Root;
  let host: HTMLElement;
  const show = (chapterId: string) => act(() => root.render(createElement(ChapterQuestion, { key: chapterId, workId: "rad-1", chapterId })));
  const button = () => host.querySelector("button")!;
  beforeEach(() => {
    localStorage.clear();
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    HTMLDialogElement.prototype.close = function () { this.open = false; };
    host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); });

  it("shows the question of the chapter it belongs to", () => {
    localStorage.setItem(storageKey("chapter-question", "rad-1"), JSON.stringify({ h1: "Što se uspoređuje?" }));
    show("h1");
    expect(button().textContent).toBe("Što se uspoređuje?");
    show("h2");
    expect(button().textContent).toBe(leftHr.chapterQuestion.add);
  });

  it("saves what is typed, and the note leaves with the person at sign-out", () => {
    show("h2");
    act(() => button().click());
    const field = document.querySelector("textarea")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, "  Koji su podaci?  ");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => [...document.querySelectorAll("button")].find((b) => b.textContent === leftHr.chapterQuestion.save)!.click());
    expect(button().textContent).toBe("Koji su podaci?");
    const key = storageKey("chapter-question", "rad-1");
    expect(JSON.parse(localStorage.getItem(key)!)).toEqual({ h2: "Koji su podaci?" });
    expect(isPersonalNote(key)).toBe(true);
  });
});
