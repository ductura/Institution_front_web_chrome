// @vitest-environment jsdom
import { act, createElement as h, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import LiveShell from "./LiveShell";

vi.mock("../../context", () => ({ useHost: () => ({ base: "" }) }));
vi.mock("./StudioWorkspace", () => ({ default: ({ visible, onTools }: { visible: boolean; onTools: () => void }) => visible ? h("button", { onClick: onTools }, "Otvori alate") : null }));
vi.mock("../../editor/shell/ShellView", () => ({ ShellView: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/components/editor/layout-prefs/LeftPanel", () => ({ LeftPanel: () => null }));
vi.mock("../../editor/toolbar/EditorToolbarHost", () => ({ EditorToolbarHost: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };
let root: Root;
afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

function mount(width: number) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: width <= Number(/max-width:\s*(\d+)px/.exec(query)?.[1] ?? 0),
    media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
  }));
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const onThread = vi.fn();
  act(() => root.render(h(LiveShell, {
    documentId: "test", facts: { studentName: null, assignmentId: "test", state: "nije_predano",
      previousId: null, nextId: null, receipt: null },
    context: null, outline: [], workHref: "/test", details: "Ogledni podaci", children: "Rad",
    banners: null, aside: null, below: null, status: null, timeline: null,
    comments: h("section", { "data-studio-comments": "", ref: (node: HTMLElement | null) => {
      node?.addEventListener("studio-thread", onThread);
    } }, h("button", { "data-new-comment": "", onClick: () => onThread("new") })),
    placed: [{ range: null, pending: false, thread: {
      id: "t7", number: 7, state: "open", revision: 1, anchor: null,
      comments: [{ id: "c7", role: "teacher", body: "Provjeri izvor", isOwn: true,
        createdWindow: "2026-11-20T10:00:00Z", deletedWindow: null }],
    } }],
  })));
  return onThread;
}

const click = (match: RegExp) => act(() => [...document.querySelectorAll("button")]
  .find(button => match.test(button.textContent?.trim() ?? ""))!.click());
const frame = () => act(async () => { await new Promise<number>(resolve => requestAnimationFrame(resolve)); });

it.each([390, 1440])("keeps the draft in the same frame on role switch and replay return at %i px", width => {
  const original = window.location.href;
  try {
    window.history.replaceState(null, "", "/test?studio=1");
    mount(width);
    const header = document.querySelector("header[data-teacher-live][data-one-bar]");
    expect(header).not.toBeNull();
    const preview = header!.querySelector<HTMLButtonElement>("[data-student-switch]")!;
    for (const pressed of ["true", "false"]) {
      act(() => preview.click());
      expect(preview.getAttribute("aria-pressed")).toBe(pressed);
      expect(document.querySelector("header[data-teacher-live]")).toBe(header);
      expect(document.querySelector('[aria-label="Pregled predanog rada"], [contenteditable="true"]')).toBeNull();
    }
    expect(document.body.textContent).not.toContain("Otvori alate");
    click(/^Studio$/);
    expect(document.body.textContent).toContain("Otvori alate");
  } finally {
    window.history.replaceState(null, "", original);
  }
});

it.each([390, 1440])("opens the plan's actual thread after leaving student preview at %i px", async width => {
  const receive = mount(width);
  const preview = document.querySelector<HTMLButtonElement>("[data-student-switch]")!;
  act(() => preview.click());
  click(/^Plan dorade/);
  click(/^V1, Općenito/);
  await frame();
  expect(preview.getAttribute("aria-pressed")).toBe("false");
  expect(receive).toHaveBeenCalledTimes(1);
  expect(receive.mock.calls[0]?.[0].detail).toBe(7);
  expect(document.querySelector('#right-tab-comments[aria-selected="true"]')).not.toBeNull();
});

it.each([390, 1440])("opens and focuses facts from the plan at %i px", async width => {
  mount(width);
  click(/^Plan dorade/);
  click(/^Podaci o radu$/);
  await frame();
  expect(document.querySelector('#right-tab-work[aria-selected="true"]')).not.toBeNull();
  expect(document.activeElement).toBe(document.querySelector('[data-tool="facts"]'));
});

it.each([390, 1440])("keeps live review read-only and opens the comment form from the reading tools at %i px", async width => {
  const receive = mount(width);
  const tools = document.querySelector('[aria-label="Alati za čitanje"]')!;
  expect(tools.querySelector("[data-toolbar-action]")).toBeNull();
  const select = tools.querySelector("select")!;
  act(() => tools.querySelector<HTMLButtonElement>('[aria-label="Povećaj tekst"]')!.click());
  expect(select.value).toBe("110");
  act(() => tools.querySelector<HTMLButtonElement>('[aria-label="Vrati na 100 %"]')!.click());
  expect(select.value).toBe("100");
  act(() => {
    select.value = "130";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(tools.querySelector('[aria-label="Vrati na 100 %"]')?.textContent).toBe("130 %");
  act(() => tools.querySelector<HTMLButtonElement>('[aria-label="Dodaj komentar"]')!.click());
  await frame();
  expect(receive).toHaveBeenCalledWith("new");
  expect(document.querySelector('#right-tab-comments[aria-selected="true"]')).not.toBeNull();
});
