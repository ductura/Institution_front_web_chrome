// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { claimDevice, DEVICE_OWNER_KEY } from "@/client/device-forget";
import { useLastEdit } from "../../editor/writing-view/last-edit";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { HostContext, type HostValue } from "../../context";
import { ReturnContext } from "../../shared/return-state";
import { readReturns } from "../home/next-read";
import { MyWorksPage } from "./WorksPage";
import { useRememberWorkspace } from "./WorksPage.resume";
import { readCourses, type CoursesRead } from "./read";

const defaults = vi.hoisted(() => ({ sort: "rok", completed: true }));
vi.mock("../../settings/views/use-view-defaults", () => ({
  useViewDefaults: () => ({ worksSort: { effective: defaults.sort }, showCompleted: { value: defaults.completed } }),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(""), useRouter: () => ({ push: vi.fn() }) }));
vi.mock("../home/next-read", () => ({ readReturns: vi.fn(async () => null) }));
vi.mock("./read", () => ({ serverHistory: vi.fn(), readCourses: vi.fn(), readExtensions: async () => new Map() }));
vi.mock("../action-log/ActionLog", () => ({ default: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const course = { id: "c1", name: "Ogledni kolegij", academicYear: "2026/2027", assignments: [
  { id: "a1", title: "Zadnji esej", dueAt: "2099-01-01T00:00:00Z", noticeFirst: false },
  { id: "a2", title: "Prvi esej", dueAt: "2099-02-01T00:00:00Z", noticeFirst: false },
  { id: "a3", title: "Predani esej", dueAt: "2099-03-01T00:00:00Z", noticeFirst: false },
] };
const ready: Extract<CoursesRead, { kind: "ready" }> = { kind: "ready", courses: [course], states: new Map([["a1", "in_progress"], ["a2", "in_progress"], ["a3", "submitted"]]) };
let root: Root;
afterEach(() => { act(() => root.unmount()); vi.mocked(readCourses).mockReset(); });

async function page(result: CoursesRead = ready) {
  const host = document.createElement("main");
  const value = { base: "/aplikacija", page: { path: "/student/moji-radovi" }, role: "student" } as unknown as HostValue;
  vi.mocked(readCourses).mockResolvedValue(result);
  root = createRoot(host);
  await act(async () => root.render(h(HostContext.Provider, { value }, h(MyWorksPage, { filter: { q: "", year: "2026/2027" } }))));
  return host;
}
const order = (host: HTMLElement) => [...host.querySelectorAll("li[data-return-row] strong")].map((t) => t.textContent);
const row = (host: HTMLElement, id: string) => host.querySelector<HTMLButtonElement>(`#radovi-${id}`)!;

it("opens in the person's default order and shows submitted works by default", async () => {
  defaults.sort = "naziv"; defaults.completed = true;
  const host = await page();
  expect(order(host)).toEqual(["Prvi esej", "Zadnji esej", "Predani esej"]); // by title; submitted works sit in their own group
});

it("hides submitted works when the default says so, and a sort this list lacks falls back to the due date", async () => {
  defaults.sort = "izmjena"; defaults.completed = false;
  const host = await page();
  expect(order(host)).toEqual(["Zadnji esej", "Prvi esej"]);
});

it("keeps an active revision in the due order with completed work hidden and links its earlier receipt", async () => {
  defaults.sort = "rok"; defaults.completed = false;
  vi.mocked(readReturns).mockResolvedValueOnce(new Map([["a3", {
    createdAt: "2098-12-01T10:00:00Z", dueAt: "2099-01-15T10:00:00Z",
  }]]));
  const host = await page({ ...ready, submitted: new Map([["a3", { submittedAt: "2098-11-30T10:00:00Z", afterDeadline: false }]]) });
  expect(order(host)).toEqual(["Zadnji esej", "Predani esej", "Prvi esej"]);
  await act(async () => row(host, "a3").click());
  expect(host.querySelector('a[aria-label="Nastavi doradu: Predani esej"][href="/aplikacija/student/radni-prostor/a3"]')?.textContent).toContain("Nastavi doradu");
  expect(host.querySelector('a[href="/aplikacija/student/radni-prostor/a3/predaja/potvrda"]')?.textContent).toContain("Prethodna predaja");
});

it("reveals hidden submitted works in place without reloading the list", async () => {
  defaults.sort = "rok"; defaults.completed = false;
  const host = await page();
  const button = Array.from(host.querySelectorAll("button")).find(b => b.textContent === "Uključi predane radove");
  expect(button).toBeDefined();
  await act(async () => button!.click());
  expect(order(host)).toEqual(["Zadnji esej", "Prvi esej", "Predani esej"]);
  expect(host.textContent).not.toContain("Uključi predane radove");
  expect(vi.mocked(readCourses)).toHaveBeenCalledTimes(1);
});

it("restores the row, expanded filters, typed query and display choices on Back, scoped to the signed-in visit", async () => {
  const host = document.createElement("main");
  document.body.append(host);
  const value = { base: "/aplikacija", page: { path: "/student/moji-radovi" }, role: "student" } as unknown as HostValue;
  const previous = history.state;
  const visits = new Map<string, Map<string, unknown>>();
  defaults.sort = "rok"; defaults.completed = true;
  vi.mocked(readCourses).mockResolvedValue(ready);
  root = createRoot(host);
  const draw = (session = visits) => act(async () => root.render(h(ReturnContext.Provider, { value: session },
    h(HostContext.Provider, { value }, h(MyWorksPage, { filter: { q: "", year: "2026/2027" } })))));
  const toggle = () => host.querySelector<HTMLButtonElement>('[aria-controls="radovi-prikaz"]')!;
  const search = () => host.querySelector<HTMLInputElement>('input[type=search]')!;
  const sort = () => host.querySelector<HTMLSelectElement>('[name=poredak]')!;
  const completed = () => host.querySelector<HTMLInputElement>('[type=checkbox]')!;
  const views = () => [...host.querySelectorAll<HTMLButtonElement>('[aria-label="Radovi po stanju"] button')];
  const state = () => views().find(b => b.getAttribute("aria-pressed") === "true")!.firstChild!.textContent;
  const year = () => host.querySelector<HTMLSelectElement>('[name=godina]')!;
  const select = (el: HTMLSelectElement, next: string) => {
    el.value = next;
    el.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  vi.stubGlobal("CSS", { escape: (s: string) => s });
  try {
    await draw();
    await act(async () => toggle().click());
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(search(), "esej");
      search().dispatchEvent(new Event("input", { bubbles: true }));
      select(year(), "");
      views().find(b => b.textContent?.startsWith("Za predati"))!.click();
      select(sort(), "naziv");
      completed().click();
    });
    await act(async () => row(host, "a2").click());
    const link = host.querySelector<HTMLAnchorElement>('section[data-return-row="a2"] a[aria-label^="Nastavi pisati"]')!;
    link.addEventListener("click", event => event.preventDefault());
    await act(async () => link.click());
    await act(async () => root.render(null));
    await draw();
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
    expect(search().value).toBe("esej");
    expect(year().value).toBe("");
    expect(state()).toBe("Za predati");
    expect(sort().value).toBe("naziv");
    expect(completed().checked).toBe(false);
    expect(host.querySelector("[data-returned]")?.getAttribute("data-return-row")).toBe("a2");
    expect(scroll).toHaveBeenCalled();
    expect(JSON.stringify(history.state)).not.toContain("esej");
    await act(async () => root.render(null));
    await draw(new Map());
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(search().value).toBe("");
    expect(year().value).toBe("2026/2027");
    expect(state()).toBe("Svi");
    expect(sort().value).toBe("rok");
    expect(completed().checked).toBe(true);
    expect(host.querySelector("[data-returned]")).toBeNull();
  } finally {
    host.remove();
    history.replaceState(previous, "");
    scroll.mockRestore();
    vi.unstubAllGlobals();
  }
});

it.each(["revision", "empty", "unavailable", "failure"])("restores the list only after the revision read settles (%s)", async outcome => {
  const host = document.createElement("main");
  document.body.append(host);
  const old = history.state;
  const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  vi.stubGlobal("CSS", { escape: (s: string) => s });
  const visits = new Map<string, Map<string, unknown>>();
  const value = { base: "/aplikacija", page: { path: "/student/moji-radovi" }, role: "student" } as unknown as HostValue;
  const draw = () => act(async () => root.render(h(ReturnContext.Provider, { value: visits },
    h(HostContext.Provider, { value }, h(MyWorksPage, { filter: { q: "", year: "2026/2027" } })))));
  const revision = new Map([["a3", { createdAt: "2098-12-01T10:00:00Z", dueAt: "2099-01-15T10:00:00Z" }]]);
  defaults.sort = "rok"; defaults.completed = true;
  vi.mocked(readCourses).mockResolvedValue({ ...ready, submitted: new Map([["a3", { submittedAt: "2098-11-30T10:00:00Z", afterDeadline: false }]]) });
  vi.mocked(readReturns).mockResolvedValueOnce(revision);
  root = createRoot(host);
  try {
    await draw();
    await act(async () => row(host, "a3").click());
    const link = host.querySelector<HTMLAnchorElement>('a[href$="a3/predaja/potvrda"]:not([aria-hidden])')!;
    link.addEventListener("click", event => event.preventDefault());
    await act(async () => link.click());
    await act(async () => root.render(null));
    let resolve!: (value: Awaited<ReturnType<typeof readReturns>>) => void;
    let reject!: () => void;
    vi.mocked(readReturns).mockImplementationOnce(() => new Promise((ok, fail) => { resolve = ok; reject = fail; }));
    await draw();
    expect(scroll).not.toHaveBeenCalled();
    await act(async () => {
      if (outcome === "failure") reject();
      else resolve(outcome === "revision" ? revision : outcome === "empty" ? new Map() : null);
    });
    expect(scroll).toHaveBeenCalled();
    expect(host.querySelector("[data-returned]")?.getAttribute("data-return-row")).toBe("a3");
    expect(host.querySelector('section[data-return-row="a3"]')?.textContent?.includes("Prethodna predaja")).toBe(outcome === "revision");
  } finally {
    host.remove();
    history.replaceState(old, "");
    scroll.mockRestore();
    vi.unstubAllGlobals();
  }
});

it("resumes only the last open workspace in the same signed-in shell, with fresh filters and revision state", async () => {
  const host = document.createElement("main");
  const value = { base: "/aplikacija", page: { path: "/student/moji-radovi" }, role: "student" } as unknown as HostValue;
  const previous = history.state;
  const visits = new Map<string, Map<string, unknown>>();
  const other = new Map<string, Map<string, unknown>>();
  const list = "/student/moji-radovi";
  const editor = "/student/radni-prostor/";
  function Shell({ route, session, q }: { route: string; session: typeof visits | null; q: string }) {
    useRememberWorkspace(session, route);
    return route === list ? h(ReturnContext.Provider, { value: session },
      h(HostContext.Provider, { value }, h(MyWorksPage, { filter: { q, year: "" } }))) : null;
  }
  root = createRoot(host);
  // Every address is an entry of its own in the history, as in the shell; an entry keeps its own filters.
  const draw = (route: string, q = "", session: typeof visits | null = visits) => {
    history.pushState(null, "");
    return act(async () => root.render(h(Shell, { route, q, session })));
  };
  const shortcut = () => host.querySelector<HTMLAnchorElement>("[data-resume-work]");
  vi.mocked(readCourses).mockResolvedValue(ready);
  try {
    await draw(list);
    expect(shortcut()).toBeNull();
    await draw(editor + "a1");
    await draw(editor + "a2");
    await draw(editor + "a1/predaja/potvrda");
    await draw(list);
    expect(shortcut()?.getAttribute("href")).toBe("/aplikacija" + editor + "a2");
    expect(shortcut()?.getAttribute("aria-label")).toContain("Prvi esej");
    expect(shortcut()?.textContent).toContain("Nastavi pisati");
    expect(JSON.stringify(history.state)).not.toContain("Prvi esej");
    await draw(list, "Zadnji");
    expect(shortcut()).toBeNull();
    await draw(editor + "a3");
    await draw(list);
    expect(shortcut()).toBeNull(); // now submitted
    await draw(editor + "a3");
    vi.mocked(readCourses).mockResolvedValueOnce({ ...ready, submitted: new Map([["a3", { submittedAt: "2098-11-30T10:00:00Z", afterDeadline: false }]]) });
    vi.mocked(readReturns).mockResolvedValueOnce(new Map([["a3", { createdAt: "2098-12-01T10:00:00Z", dueAt: "2099-01-15T10:00:00Z" }]]));
    await draw(list);
    expect(shortcut()?.textContent).toContain("Nastavi doradu");
    expect(shortcut()?.getAttribute("href")).toBe("/aplikacija" + editor + "a3");
    await draw(editor + "a1");
    await draw("/odjava", "", null);
    await draw(list, "", other);
    expect(shortcut()).toBeNull();
    await draw(list, "", visits);
    expect(shortcut()).toBeNull();
  } finally {
    history.replaceState(previous, "");
  }
});

it("reopens the edited paragraph from My Works without focusing the mobile keyboard", async () => {
  const visits = new Map<string, Map<string, unknown>>();
  const list = "/student/moji-radovi";
  const workspace = "/student/radni-prostor/a2";
  const value = { base: "/aplikacija", page: { path: list }, role: "student" } as unknown as HostValue;
  const previous = history.state;
  const key = "ductura.editor.edit-place.example-a2";
  const host = document.createElement("main");
  const stage = document.createElement("div");
  stage.dataset.workScroll = "";
  document.body.append(host, stage);
  root = createRoot(host);
  vi.mocked(readCourses).mockResolvedValue(ready);
  const paragraph = (nodeId: string, text: string) => ({
    type: "paragraph", attrs: { nodeId }, content: [{ type: "text", text }],
  });
  const open = (content: object[]) => new Editor({
    element: stage, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: { type: "doc", content },
  });
  function Workspace({ editor }: { editor: Editor }) {
    useLastEdit(editor, "example-a2", true);
    return null;
  }
  function Shell({ route, editor }: { route: string; editor: Editor | null }) {
    useRememberWorkspace(visits, route);
    if (route === workspace && editor) return h(Workspace, { editor });
    return route === list ? h(ReturnContext.Provider, { value: visits },
      h(HostContext.Provider, { value }, h(MyWorksPage, { filter: { q: "", year: "" } }))) : null;
  }
  const draw = (route: string, editor: Editor | null) => act(async () => root.render(h(Shell, { route, editor })));
  const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  let editor = open([paragraph("body", "Uvod i cilj")]);
  try {
    // EditorPage.scope claims the signed-in person’s device before mounting the work.
    expect(claimDevice("a".repeat(64))).toBe(true);
    await draw(workspace, editor);
    await frame();
    editor.view.focus();
    editor.commands.setTextSelection(5);
    editor.view.dispatch(editor.state.tr.insertText(" rada"));
    expect(sessionStorage.getItem(key)).toBe(JSON.stringify({ block: "body", offset: 9 }));
    const saved = editor.getJSON().content!;
    await draw(list, null);
    editor.destroy();
    const shortcut = host.querySelector<HTMLAnchorElement>("[data-resume-work]")!;
    expect(shortcut.textContent).toContain("Nastavi pisati");
    expect(shortcut.pathname).toBe(value.base + workspace);
    expect(shortcut.search + shortcut.hash).toBe("");
    // Route the actual list link in this test shell. The document has gained a paragraph above the edit.
    let destination = "";
    shortcut.addEventListener("click", event => {
      event.preventDefault();
      destination = shortcut.pathname.slice(value.base.length);
    });
    await act(async () => shortcut.click());
    editor = open([paragraph("summary", "Sažetak"), ...saved]);
    const coords = vi.spyOn(editor.view, "coordsAtPos").mockReturnValue({ left: 10, right: 10, top: 600, bottom: 620 });
    vi.spyOn(stage, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 390, 450));
    await draw(destination, editor);
    await frame();
    await frame();
    expect(editor.state.selection.$head.parent.attrs.nodeId).toBe("body");
    expect(editor.state.selection.$head.parentOffset).toBe(9);
    expect(coords).toHaveBeenCalledWith(editor.state.selection.head);
    expect(stage.scrollTop).toBe(450);
    expect(editor.isFocused).toBe(false);
    expect(document.activeElement).not.toBe(editor.view.dom);
  } finally {
    await draw("/odjava", null);
    editor.destroy();
    host.remove();
    stage.remove();
    sessionStorage.removeItem(key);
    localStorage.removeItem(key);
    localStorage.removeItem(DEVICE_OWNER_KEY);
    history.replaceState(previous, "");
  }
});
