// @vitest-environment jsdom
import { act, createElement as h, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { onRevealSection } from "@/components/editor/layout-prefs/reveal-section";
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
    context: null, outline: [], workHref: "/test", details: "Ogledni podaci", children: h("div", { "data-node-id": "outer" }, h("p", { "data-node-id": "inner" }, "Rad u okviru")),
    banners: null, aside: null, below: null, status: null, timeline: "Sesije",
    versions: [
      { kind: "submission", revision: 3, savedMinute: "2026-11-18T10:00:00Z" },
      { kind: "checkpoint", revision: 4, savedMinute: "2026-11-19T10:00:00Z" },
    ],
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

it.each([390, 1440])("opens live Studio destinations including hidden panels at %i px", async width => {
  mount(width);
  const choose = (label: RegExp) => {
    click(/^Studio$/);
    click(/^Otvori alate$/);
    click(label);
  };
  choose(/^Pronađi u radu/);
  const input = document.querySelector<HTMLInputElement>('dialog input[type="search"]')!;
  expect(input.labels?.[0]?.textContent).toBe("Pronađi");
  expect(document.activeElement).toBe(input);
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "Rad u okviru");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(document.querySelectorAll("dialog mark")).toHaveLength(1);
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "traženi pojam");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(document.querySelector('dialog [role="status"]')?.textContent).toBe("Nema rezultata za ovaj izraz.");
  input.blur();
  click(/^Nova pretraga$/);
  expect(input.value).toBe("");
  expect(document.activeElement).toBe(input);
  act(() => document.querySelector<HTMLButtonElement>("dialog header button")!.click());
  choose(/^Prikaz$/);
  expect(document.querySelector("dialog h2")?.textContent).toBe("Prikaz rada");
  click(/^Gotovo$/);
  choose(/^Čitaj naglas/);
  await frame();
  expect(document.querySelector("dialog h2")?.textContent).toBe("Čitanje naglas");
  act(() => document.querySelector<HTMLButtonElement>("dialog header button")!.click());
  choose(/^Komentari i prijedlozi/);
  await frame();
  expect(document.querySelector('#right-tab-comments[aria-selected="true"]')).not.toBeNull();
});

it.each([320, 1440])("keeps live sessions separate from submitted replays at %i px", width => {
  mount(width);
  const markers = Array.from(document.querySelectorAll("[data-student-tools] [data-appearance-element]"), tool => tool.getAttribute("data-appearance-element"));
  expect(markers).toContain("reader-history");
  expect(markers).toContain("reader-scale");
  expect(new Set(markers).size).toBe(markers.length);
  click(/^Povijest rada$/);
  expect(Array.from(document.querySelectorAll("dialog a"), link => link.getAttribute("href"))).toEqual([
    "/test/reprodukcija", "/test/reprodukcija?predano=3",
  ]);
  const reveal = vi.fn();
  const off = onRevealSection(reveal);
  try {
    click(/^Sesije pisanja$/);
    expect(Array.from(document.querySelectorAll("dialog h2"), h => h.textContent)).not.toContain("Povijest rada");
    expect(reveal).toHaveBeenCalledWith("history");
  } finally { off(); }
});
