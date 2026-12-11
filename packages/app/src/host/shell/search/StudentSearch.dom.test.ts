// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import type { MyAssignmentsRead } from "../../../../../../src/components/student/my-assignments-read.ts";
import type { InboxAnswer } from "../notifications/inbox";
import { StudentSearch, type SearchReads } from "./StudentSearch";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has no modal dialog; opening it only marks it open.
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

// Invented identifiers and names only.
const COURSE = "c1000000-0000-4000-8000-000000000001";
const TASK = "a1000000-0000-4000-8000-000000000001";
const ready: MyAssignmentsRead = { kind: "ready", courses: [{ id: COURSE, name: "Uvod u ekonomiju", assignments: [
  { id: TASK, title: "Esej o tržištu", dueAt: "2099-12-20T22:00:00.000Z", noticeFirst: false },
] }] };
const emptyInbox: InboxAnswer = { ok: true, body: { notifications: [], nextBefore: null } };

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.replaceChildren(); localStorage.clear(); });
const flush = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });

function mount(answers: MyAssignmentsRead[]) {
  const calls = { assignments: 0 };
  const gone: string[] = [];
  const reads: SearchReads = {
    assignments: async () => answers[Math.min(calls.assignments++, answers.length - 1)]!,
    inbox: { list: async () => emptyInbox, markRead: async () => emptyInbox },
  };
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(createElement(StudentSearch, { navigate: (to: string) => gone.push(to), reads })));
  return { calls, gone };
}
const searchButton = () => document.querySelector<HTMLButtonElement>('button[data-rail-art="search"]')!;
const ctrlK = () => act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true })); });

describe("STU-PRETRAGA student search", () => {
  it("reads nothing until it is opened", () => {
    const { calls } = mount([ready]);
    expect(calls.assignments).toBe(0);
    expect(searchButton().getAttribute("aria-keyshortcuts")).toBe("Control+K Meta+K");
    expect(searchButton().getAttribute("data-rail-label")).toBe("Pretraga");
  });
  it("opens on Ctrl+K, lists the student's tasks and courses, and goes to the chosen one", async () => {
    const { calls, gone } = mount([ready]);
    ctrlK();
    await flush();
    expect(calls.assignments).toBe(1);
    expect(document.querySelector("dialog")?.textContent).toContain("Pretraga");
    const option = [...document.querySelectorAll('[role="option"]')].find((o) => o.textContent?.includes("Esej o tržištu"));
    expect(option).toBeDefined();
    expect(document.body.textContent).toContain("Uvod u ekonomiju");
    act(() => (option as HTMLElement).click());
    expect(gone).toEqual([`/zadatak/${TASK}`]);
  });
  it("says when the search cannot read, and tries again on the next open", async () => {
    const { calls } = mount([{ kind: "unavailable" }, ready]);
    act(() => searchButton().click());
    await flush();
    expect(document.body.textContent).toContain("Pretraga trenutačno nije dostupna.");
    ctrlK();
    ctrlK();
    await flush();
    expect(calls.assignments).toBe(2);
    expect(document.body.textContent).toContain("Esej o tržištu");
  });
});
