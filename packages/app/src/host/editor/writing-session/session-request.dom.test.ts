// @vitest-environment jsdom
// ED-CIJELI owner decision 10: the palette's start/end requests reach the footer.
import { Editor } from "@tiptap/core";
import { createEditorExtensionsV4 } from "@/editor";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { WritingSessionHost } from "./WritingSessionHost";
import { writingSessionHr as t } from "./messages.hr";
import { saveSession } from "./session-model";
import { sessionTaskSlot, requestWritingSession } from "./session-request";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

const doc = { descendants: () => undefined, forEach: () => undefined, content: { size: 0 }, textContent: "", textBetween: () => "" };
const editor = { isDestroyed: false, isEditable: true, state: { doc }, on: () => undefined, off: () => undefined } as never;

describe("requestWritingSession", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; window.localStorage.clear(); });
  it("start opens the goal dialog, end does nothing without a session", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(WritingSessionHost, { editor, scope: "s", workId: "w", readOnly: false })); });
    expect(document.querySelectorAll("dialog[open]").length).toBe(0);
    await act(async () => { requestWritingSession("end"); });
    expect(document.querySelectorAll("dialog[open]").length).toBe(0);
    await act(async () => { requestWritingSession("start"); });
    expect(document.querySelectorAll("dialog[open]").length).toBe(1);
  });

  it("quiet: no row of its own, yet the palette's start still opens the goal dialog", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(WritingSessionHost, { editor, scope: "s", workId: "w", readOnly: false, quiet: true })); });
    expect(document.querySelector("[data-writing-session]")).toBeNull();
    expect(document.body.textContent).not.toContain("cilj za danas");
    await act(async () => { requestWritingSession("start"); });
    expect(document.querySelectorAll("dialog[open]").length).toBe(1);
  });

  it("counts a saved revision loaded silently after the session resumes", () => {
    const sheet = new Editor({ extensions: createEditorExtensionsV4() });
    try {
      saveSession(localStorage, "s", "w", {
        startedAt: Date.now(), goalWords: 150, goalMinutes: 25, startWords: 2, startChapters: {},
      });
      const before = JSON.stringify(localStorage);
      root = createRoot(document.body.appendChild(document.createElement("div")));
      act(() => root!.render(h(WritingSessionHost, { editor: sheet, scope: "s", workId: "w", readOnly: false })));
      const progress = () => document.querySelector("[data-session-progress]")?.textContent;
      act(() => {
        sheet.commands.setContent("<p>Ogledni početak. Zamišljena rečenica od pet riječi.</p>", { emitUpdate: false });
      });
      expect(progress()).toContain("+5 / 150");
      expect(JSON.stringify(localStorage)).toEqual(before);
      act(() => { sheet.commands.insertContent("Još "); });
      expect(progress()).toContain("+6 / 150");
    } finally {
      sheet.destroy();
    }
  });

  const task = { id: "private-id", text: "Provjeri izvor ove tvrdnje." };
  const offer = () => {
    const slot = sessionTaskSlot(editor);
    if (!slot || !("offer" in slot)) throw new Error("missing session");
    act(() => slot.offer(task));
  };
  const press = (text: string) => act(() => {
    Array.from(document.querySelectorAll<HTMLButtonElement>("dialog[open] button")).find(b => b.textContent === text)!.click();
  });
  const show = (workId: string, readOnly = false) => {
    root ??= createRoot(document.body.appendChild(document.createElement("div")));
    act(() => root!.render(h(WritingSessionHost, { editor, scope: "s", workId, readOnly, quiet: true })));
  };

  it("previews a comment, starts only on confirmation and never saves the comment in either record", () => {
    show("w");
    offer();
    expect(document.querySelector("dialog[open]")?.textContent).toContain(task.text);
    expect(localStorage.length).toBe(0);
    press(t.cancel);
    act(() => requestWritingSession("start"));
    expect(document.body.textContent).not.toContain(task.text);
    press(t.cancel);
    offer();
    press(t.confirm);
    expect(sessionTaskSlot(editor)).toEqual({ activeId: task.id });
    expect(localStorage.length).toBe(1);
    expect(JSON.stringify(localStorage)).not.toContain(task.text);
    expect(JSON.stringify(localStorage)).not.toContain(task.id);
    act(() => requestWritingSession("start"));
    expect(document.querySelector("dialog[open]")).toBeNull();
    act(() => requestWritingSession("end"));
    expect(document.querySelector("dialog[open]")?.textContent).toContain(task.text);
    expect(JSON.stringify(localStorage)).not.toContain(task.text);
    expect(JSON.stringify(localStorage)).not.toContain(task.id);
  });

  it("preserves a session started elsewhere while the task preview was open", () => {
    show("w");
    offer();
    saveSession(localStorage, "s", "w", {
      startedAt: Date.now(), goalWords: 500, goalMinutes: 90, startWords: 7, startChapters: {},
    });
    const before = JSON.stringify(localStorage);
    press(t.confirm);
    expect(JSON.stringify(localStorage)).toEqual(before);
    expect(sessionTaskSlot(editor)).toEqual({ activeId: null });
    act(() => requestWritingSession("end"));
    expect(document.querySelector("dialog[open]")?.textContent).not.toContain(task.text);
  });

  it("discards the pending task on work change and unregisters the read-only host", () => {
    show("a");
    offer();
    show("b");
    expect(document.body.textContent).not.toContain(task.text);
    expect(document.querySelector("dialog[open]")).toBeNull();
    offer();
    show("b", true);
    expect(sessionTaskSlot(editor)).toBeUndefined();
    expect(document.body.textContent).not.toContain(task.text);
    expect(localStorage.length).toBe(0);
  });
});
