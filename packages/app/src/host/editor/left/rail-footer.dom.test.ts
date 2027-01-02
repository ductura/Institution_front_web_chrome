// @vitest-environment jsdom
// ED-CIJELI (left panel): the rail footer is a button (prototype .rfoot) that opens the "Napredak" section.
import { Editor } from "@tiptap/core";
import { act, createElement, Fragment } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { editorPanelLayoutsHr } from "@/lib/i18n/messages.hr";

import { SaveStateMirror } from "@/components/editor/save-state/save-state-store";
import { createEditorExtensionsV3 } from "../../../../../editor-core/src/editor/schema";
import { CommentCardHost } from "../comments/CommentCard";
import { studentFeed, feedKey, type PanelSnapshot } from "../comments/student-feed";
import type { Comment } from "../comments/model";
import { publishSessionGoal } from "../writing-session/session-goal";
import { RailFooter } from "./LeftSectionsHost";
import * as wordCounts from "./word-counts";
import { storageKey, zagrebDay } from "./left-model";

const status = vi.hoisted(() => ({ words: null as number | null, editor: null as Editor | null }));

function sampleWork() {
  return new Editor({ extensions: createEditorExtensionsV3(), content: `<p>${"riječ ".repeat(1200)}</p>` });
}

vi.mock("../../../../../../src/components/editor/LocalDocument.tsx", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  useLocalDocumentId: () => "doc",
  useLocalEditor: () => status.editor,
  useLocalSignedOut: () => false,
  useLocalEditorIfAny: () => status.editor,
  useLocalWordsIfAny: () => status.words,
}));

async function footText(workId?: string, now?: Date): Promise<string> {
  const mount = document.createElement("div");
  document.body.append(mount);
  const root = createRoot(mount);
  await act(async () => { root.render(createElement(RailFooter, { range: { min: 2000, max: 2500 }, dueAt: null, workId, now })); });
  // STUD-2: the button also carries the scope's label, percent and meter; the words line keeps its own element.
  const text = mount.querySelector("button[data-rail-foot] [data-foot-words]")!.textContent!;
  const head = mount.querySelector("button[data-rail-foot] [data-foot-head]")!.textContent!;
  const meter = mount.querySelector<HTMLElement>("button[data-rail-foot] [data-foot-meter] > i")!.style.width;
  await act(async () => { root.unmount(); });
  mount.remove();
  return `${head} | ${meter} | ${text}`;
}

describe("rail footer", () => {
  it("uses the journal even for zero without projecting the editor until the journal is unavailable", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const editor = status.editor = sampleWork();
    const read = vi.spyOn(wordCounts, "workWordCounts");
    try {
      status.words = 1252;
      expect(await footText()).toBe("Opseg63 % | 63% | 1 252 od 2 000 riječi");
      status.words = 0;
      expect(await footText()).toContain("0 od 2 000 riječi");
      expect(read).not.toHaveBeenCalled();
      status.words = null;
      expect(await footText()).toBe("Opseg60 % | 60% | 1 200 od 2 000 riječi");
      expect(read).toHaveBeenCalledWith(editor.state.doc);
    } finally {
      read.mockRestore();
      status.words = null;
      status.editor = null;
      editor.destroy();
    }
  });

  // STUD-2 (package `.goal`): a writing session with a word goal turns the meter into "Današnji cilj"; without it, "Opseg".
  it("shows the session's words against its goal as today's goal while a session runs", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    status.words = 1252;
    publishSessionGoal({ written: 320, goal: 1000 });
    try {
      expect(await footText()).toBe("Današnji cilj32 % | 32% | 320 od 1 000 riječi");
      publishSessionGoal({ written: -5, goal: 0 });
      expect(await footText()).toBe("Opseg63 % | 63% | 1 252 od 2 000 riječi");
    } finally {
      publishSessionGoal(null);
      status.words = null;
    }
  });

  // ED-OGL (sample workspace.js `progress`): with a daily goal in "Moj plan", the foot is today's words against it.
  it("shows today's words against the plan's daily goal, counted from the first count of the day", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const now = new Date("2026-12-18T10:00:00Z");
    const editor = status.editor = sampleWork();
    localStorage.setItem(storageKey("plan", "rad-cilj"), JSON.stringify({ goal: 700 }));
    try {
      // The first visit of the day keeps the count it finds, so nothing is written yet.
      expect(await footText("rad-cilj", now)).toBe("Današnji cilj0 % | 0% | 0 od 700 riječi");
      expect(JSON.parse(localStorage.getItem(storageKey("day-start", "rad-cilj"))!)).toEqual({ day: zagrebDay(now.toISOString()), words: 1200 });
      localStorage.setItem(storageKey("day-start", "rad-cilj"), JSON.stringify({ day: zagrebDay(now.toISOString()), words: 1000 }));
      expect(await footText("rad-cilj", now)).toBe("Današnji cilj29 % | 29% | 200 od 700 riječi");
      // Without a goal in the plan the foot stays the work's scope.
      expect(await footText("rad-bez-cilja", now)).toBe("Opseg60 % | 60% | 1 200 od 2 000 riječi");
    } finally {
      status.editor = null;
      editor.destroy();
      localStorage.clear();
    }
  });

  it("keeps the deadline, last confirmation and live comment count with a daily goal", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.useFakeTimers();
    const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(), content: "<p>Primjer</p>" });
    const feed = studentFeed();
    const item: Comment = {
      id: "one", role: "teacher", kind: null, text: "Ogledni komentar", general: true,
      place: { from: 0, to: 0, quote: "", lost: false }, also: [], resolved: false,
      confirmed: null, round: 1, ts: 0, replies: [], template: null,
    };
    const snapshot = (load: PanelSnapshot["load"], id = "doc"): PanelSnapshot => ({
      key: feedKey(id, null), load, anchorOf: () => null, onSessionEnd: vi.fn(), refresh: vi.fn(),
    });
    feed.publish(snapshot({ kind: "loading" }));
    status.editor = editor;
    const mount = document.createElement("div");
    const root = createRoot(mount);
    const show = (blocked: boolean, dueAt = "2026-12-20T22:59:00Z", id = "doc", visible = true) => act(() => {
      root.render(createElement(Fragment, null,
        createElement(SaveStateMirror, { level: "device", blocked, confirmedAt: "2026-12-19T09:05:00Z" }),
        createElement(CommentCardHost, { documentId: id, session: null, feed }),
        visible && createElement(RailFooter, { range: null, dueAt }),
      ));
    });
    publishSessionGoal({ written: 15, goal: 50 });
    try {
      await show(false);
      await act(async () => { await vi.advanceTimersByTimeAsync(500); });
      expect(mount.textContent).toContain("Današnji cilj");
      expect(mount.textContent).toContain("Opći rok zadatka: 20. 12. 2026., 23:59");
      expect(mount.textContent).toContain("Zadnja potvrda: 19. 12. 2026., 10:05");
      expect(mount.querySelector("[data-foot-comments]")).toBeNull();
      const comments = [item, { ...item, id: "two", general: false, place: { ...item.place, lost: true } },
        { ...item, id: "three", resolved: true }];
      const ready = { kind: "ready", comments, round: 1, templates: [] } as const;
      const read = vi.spyOn(comments, "filter");
      await act(async () => { feed.publish(snapshot(ready)); });
      expect(mount.textContent).toContain("2 otvorena komentara");
      const progress = mount.querySelector("button[data-rail-foot]")!;
      expect(progress.textContent).toContain("Današnji cilj");
      for (const field of ["deadline", "receipt", "comments"]) {
        const detail = mount.querySelector(`[data-foot-${field}]`)!;
        expect(detail.closest("button")).toBeNull();
        expect(detail.parentElement?.nextElementSibling).toBe(progress);
      }
      read.mockClear();
      await show(false);
      expect(read).not.toHaveBeenCalled();
      read.mockRestore();
      await show(false, undefined, "doc", false);
      await show(false);
      expect(mount.textContent).toContain("2 otvorena komentara");
      await show(true, "nije datum");
      expect(mount.querySelector("[data-foot-receipt]")).toBeNull();
      expect(mount.querySelector("[data-foot-deadline]")).toBeNull();
      await act(async () => { feed.publish(snapshot({ ...ready, comments: [] })); });
      expect(mount.textContent).toContain("0 otvorenih komentara");
      await act(async () => { root.render(null); });
      feed.publish(snapshot(ready, "other"));
      await show(false, undefined, "other");
      expect(mount.querySelector("[data-foot-comments]")).toBeNull();
    } finally {
      await act(async () => { root.unmount(); });
      status.editor = null;
      editor.destroy();
      publishSessionGoal(null);
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it("opens the Napredak section when pressed", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const editor = status.editor = sampleWork();
    const host = document.createElement("div");
    host.setAttribute("data-panel-scroll", "");
    // STUD-2: the parts sit inside the package's row "Struktura rada"; pressing the foot opens "Napredak" and that row.
    host.innerHTML = `<div data-rail-sections><details data-rail-group="structure"><summary>Struktura rada</summary><div>`
      + `<details data-rail-section="deadlines"><summary>Rokovi</summary></details>`
      + `<details data-rail-section="progress"><summary>${editorPanelLayoutsHr.leftSections.progress}</summary></details></div></details></div>`;
    document.body.append(host);
    const mount = document.createElement("div");
    host.append(mount);
    const root = createRoot(mount);
    await act(async () => { root.render(createElement(RailFooter, { range: null, dueAt: null })); });
    const button = mount.querySelector<HTMLButtonElement>("button[data-rail-foot]")!;
    expect(button.textContent).toBe("1 200 riječi");
    const [group, other, progress] = Array.from(host.querySelectorAll("details"));
    await act(async () => { button.click(); });
    expect(progress!.open).toBe(true);
    expect(group!.open).toBe(true);
    expect(other!.open).toBe(false);
    await act(async () => { root.unmount(); });
    host.remove();
    status.editor = null;
    editor.destroy();
  });
});
