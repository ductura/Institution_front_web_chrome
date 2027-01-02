// @vitest-environment jsdom
// EF-100: each chapter keeps its own question on this device; the document is not touched. All text is invented.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { isPersonalNote } from "../../../../../../src/client/device-forget";
import { ChapterQuestion, ChapterQuestionDialog } from "./ChapterQuestion";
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
  const type = (text: string) => act(() => {
    const field = document.querySelector("textarea")!;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const save = () => act(() => [...document.querySelectorAll("button")].find((b) => b.textContent === leftHr.chapterQuestion.save)!.click());
  beforeEach(() => {
    localStorage.clear();
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    HTMLDialogElement.prototype.close = function () { this.open = false; };
    host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); });

  it("shows the question of the chapter it belongs to, and an empty one takes no room", () => {
    localStorage.setItem(storageKey("chapter-question", "rad-1"), JSON.stringify({ h1: "Što se uspoređuje?", h2: "Koji su podaci?" }));
    show("h1");
    expect(button().textContent).toBe("Što se uspoređuje?");
    show("h2");
    expect(button().textContent).toBe("Koji su podaci?");
    show("h3");
    expect(host.innerHTML).toBe("");
  });

  it("is written from the chapter's menu, and the note leaves with the person at sign-out", () => {
    const panel = createRoot(document.body.appendChild(document.createElement("div")));
    show("h2");
    act(() => panel.render(createElement(ChapterQuestionDialog, { workId: "rad-1", chapterId: "h2", onClose: () => panel.unmount() })));
    type("  Koji su podaci?  ");
    save();
    expect(button().textContent).toBe("Koji su podaci?");
    const key = storageKey("chapter-question", "rad-1");
    expect(JSON.parse(localStorage.getItem(key)!)).toEqual({ h2: "Koji su podaci?" });
    expect(isPersonalNote(key)).toBe(true);
  });

  it("is removed when saved empty", () => {
    localStorage.setItem(storageKey("chapter-question", "rad-1"), JSON.stringify({ h2: "Koji su podaci?" }));
    show("h2");
    act(() => button().click());
    type(" ");
    save();
    expect(host.innerHTML).toBe("");
  });
});
