// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { MyAssignmentsRead } from "../../../../../../src/components/student/my-assignments-read.ts";
import type { InboxAnswer, InboxTransport } from "../notifications/inbox";
import { notificationKindText, submissionWithdrawnText } from "../notifications/text";
import vectors from "../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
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
// The contract's own history: a submission, then its withdrawal.
const withdrawalEvents = (vectors as { route: string; name: string; response: { body: { events: unknown[] } } }[])
  .find((v) => v.route === "student.submission-history.get" && v.name === "history")!.response.body.events.slice(0, 2);
const emptyInbox: InboxAnswer = { ok: true, body: { notifications: [], nextBefore: null } };

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.replaceChildren(); localStorage.clear(); });
const flush = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });

function mount(answers: MyAssignmentsRead[], inbox: Partial<InboxTransport> = {}, history?: SearchReads["history"]) {
  const calls = { assignments: 0 };
  const gone: string[] = [];
  const reads: SearchReads = {
    assignments: async () => answers[Math.min(calls.assignments++, answers.length - 1)]!,
    inbox: { list: async () => emptyInbox, markRead: async () => emptyInbox, ...inbox },
    history,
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
  const press = (key: string) => act(() => {
    document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });
  it("returns to the launcher when a click leaves the previous field focused", async () => {
    const { gone } = mount([ready]);
    const field = document.body.appendChild(document.createElement("input"));
    field.focus();
    act(() => searchButton().click());
    await flush();
    expect(document.activeElement).toBe(document.querySelector("dialog input"));
    press("Escape");
    expect(document.activeElement).toBe(searchButton());
    expect(gone).toEqual([]);
  });
  it("restores the shortcut origin on cancel and Enter opens exactly the highlighted course", async () => {
    const { gone } = mount([ready]);
    const field = document.body.appendChild(document.createElement("input"));
    field.focus();
    ctrlK();
    await flush();
    press("Escape");
    expect(document.activeElement).toBe(field);
    ctrlK();
    await flush();
    const input = document.querySelector("dialog input")!;
    // The palette lists navigation shortcuts before the task and its course.
    const options = [...document.querySelectorAll('[role="option"]')];
    const taskIndex = options.findIndex(option => option.textContent?.includes("Esej o tržištu"));
    expect(taskIndex).toBeGreaterThanOrEqual(0);
    for (let step = 0; step < taskIndex; step++) press("ArrowDown");
    expect(document.querySelector('[role="option"][aria-selected="true"]')).toBe(options[taskIndex]);
    press("ArrowDown");
    const selected = document.querySelector('[role="option"][aria-selected="true"]')!;
    expect(selected.textContent).toContain("Uvod u ekonomiju");
    expect(input.getAttribute("aria-activedescendant")).toBe(selected.id);
    expect(document.activeElement).toBe(input);
    press("Enter");
    expect(gone).toEqual([`/zadaci/kolegiji/${COURSE}`]);
    expect(document.querySelector("dialog[open]")).toBeNull();
  });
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
  const line = (n: number, kind: string) => ({ id: `00000000-0000-4000-8000-00000000300${n}`, kind, targetId: TASK, createdAt: "2026-12-09T08:00:00.000Z", readAt: null, archivedAt: null, snoozedUntil: null });
  const page = (...items: unknown[]) => async (): Promise<InboxAnswer> => ({ ok: true, body: { notifications: items, nextBefore: null } });
  const noticeLabels = async (query: string) => {
    ctrlK();
    await flush();
    await flush();
    const input = document.querySelector<HTMLInputElement>("dialog input")!;
    act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, query); input.dispatchEvent(new Event("input", { bubbles: true })); });
    return [...document.querySelectorAll('[role="option"]')].map((o) => o.textContent ?? "");
  };
  it("finds questionnaire and mentorship notifications too, as the bell shows them", async () => {
    mount([ready], { listQuestionnaires: page(line(1, "questionnaire_opened")), listMentorship: page(line(2, "mentorship_opened")) });
    const labels = await noticeLabels("o");
    expect(labels.some((l) => l.includes(notificationKindText.questionnaire_opened))).toBe(true);
    expect(labels.some((l) => l.includes(notificationKindText.mentorship_opened))).toBe(true);
  });
  it("says a recorded submission was withdrawn once its history ends with the withdrawal", async () => {
    const history = () => (async () => ({ ok: true as const, status: 200, body: { withdrawalAllowed: true, dueAt: "2099-12-20T22:59:00.000Z", events: withdrawalEvents } })) as never;
    mount([ready], { list: page(line(3, "submission_recorded")) }, history);
    const labels = await noticeLabels("predaja");
    expect(labels.some((l) => l.includes(submissionWithdrawnText))).toBe(true);
    expect(labels.some((l) => l.includes(notificationKindText.submission_recorded))).toBe(false);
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

const roles = vi.hoisted(() => ({ readRoleItems: vi.fn(), readPeople: vi.fn() }));
vi.mock("./role-items", () => roles);

describe("role palette", () => {
  function mountRole(role: "operator" | "teacher" | "admin") {
    const navigate = vi.fn();
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(createElement(StudentSearch, {
      role, navigate, pages: [{ href: "/profil", label: "Profil" }],
    })));
    return navigate;
  }
  it("opens operator navigation with Cmd+K without reading student or staff data", async () => {
    const navigate = mountRole("operator");
    act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true })); });
    await flush();
    act(() => document.querySelector<HTMLElement>('[role="option"]')!.click());
    expect(navigate).toHaveBeenCalledWith("/profil");
    expect(roles.readRoleItems).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
  });
  it("clears an empty result without closing the dialog or navigating", async () => {
    const navigate = mountRole("operator");
    ctrlK();
    await flush();
    const input = document.querySelector<HTMLInputElement>("dialog input")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "nepostojeće");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(document.querySelector('[role="status"]')?.textContent).toContain("Ništa ne odgovara upitu.");
    const reset = [...document.querySelectorAll("dialog button")].find(b => b.textContent === "Očisti upit") as HTMLButtonElement;
    reset.focus();
    act(() => reset.click());
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("");
    expect(document.querySelector('[role="option"]')?.textContent).toContain("Profil");
    expect(reset.isConnected).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });
  it("searches teacher rosters only after typing and never saves person hits", async () => {
    const navigate = mountRole("teacher");
    const index = { commands: [], routes: new Map() };
    roles.readRoleItems.mockResolvedValue(index);
    roles.readPeople.mockResolvedValue({
      incompleteRosters: true,
      commands: [{ id: "student:1:2", label: "Primjer", group: "Studenti" }],
      routes: new Map([["student:1:2", "/nastavnik/popis"]]),
    });
    act(() => searchButton().click());
    await flush();
    await flush();
    expect(roles.readRoleItems).toHaveBeenCalledWith("teacher", expect.anything());
    expect(roles.readPeople).not.toHaveBeenCalled();
    const input = document.querySelector<HTMLInputElement>("dialog input")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "Primjer");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 250)); });
    expect(document.querySelector('[role="status"]')?.textContent).toContain("Neki popisi studenata");
    expect(roles.readPeople).toHaveBeenCalledWith("teacher", index, expect.any(Function));
    act(() => document.querySelector<HTMLElement>('[role="option"]')!.click());
    expect(navigate).toHaveBeenCalledWith("/nastavnik/popis");
    expect(localStorage.length).toBe(0);
  });
  it("finds a work by student and assignment together and opens it directly without saving the search", async () => {
    const navigate = mountRole("teacher");
    roles.readRoleItems.mockResolvedValueOnce({ commands: [], routes: new Map() });
    const id = "work:c:x:s";
    roles.readPeople.mockResolvedValueOnce({
      commands: [{ id, label: "Skica", group: "Radovi", hint: "Una Šarić, Dizajn, Predano", searchOnly: true }],
      routes: new Map([[id, "/nastavnik/rad/ogledni-1"]]),
    });
    ctrlK();
    await flush();
    await flush();
    const input = document.querySelector<HTMLInputElement>("dialog input")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "saric skica");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 250)); });
    const result = document.querySelector<HTMLElement>('[role="option"]')!;
    expect(result.textContent).toContain("Šarić");
    act(() => result.click());
    expect(navigate).toHaveBeenCalledWith("/nastavnik/rad/ogledni-1");
    expect(localStorage.length).toBe(0);
  });
  it("keeps admin course matches when people cannot be read", async () => {
    roles.readRoleItems.mockResolvedValueOnce({
      commands: [{ id: "adminCourse:c", label: "Dizajn", group: "Kolegiji" }],
      routes: new Map([["adminCourse:c", "/ustanova/kolegiji"]]),
    });
    roles.readPeople.mockRejectedValueOnce(new Error("offline"));
    const navigate = mountRole("admin");
    ctrlK();
    await flush();
    await flush();
    const input = document.querySelector<HTMLInputElement>("dialog input")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "Dizajn");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 250)); });
    expect(document.querySelector('[role="status"]')?.textContent).toContain("Pretraga osoba");
    act(() => document.querySelector<HTMLElement>('[role="option"]')!.click());
    expect(navigate).toHaveBeenCalledWith("/ustanova/kolegiji");
  });
  it("keeps admin navigation available on read failure", async () => {
    roles.readRoleItems.mockRejectedValueOnce(new Error("offline"));
    const navigate = mountRole("admin");
    ctrlK();
    await flush();
    await flush();
    expect(document.querySelector('[role="status"]')?.textContent).toContain("nije dostupna");
    const profile = [...document.querySelectorAll<HTMLElement>('[role="option"]')]
      .find(option => option.textContent?.includes("Profil"));
    expect(profile).toBeDefined();
    act(() => profile!.click());
    expect(navigate).toHaveBeenCalledWith("/profil");
  });
});
