// @vitest-environment jsdom
// STUD-1: the phone's bottom dock (student package workspace.js `dock()`) opens what the side buttons and the tabs open.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { EditorPanelLayout } from "./EditorPanelLayout";

vi.mock("./LeftPanel", () => ({ LeftPanel: () => <nav>Struktura za test</nav> }));
vi.mock("./RightPanel", () => ({ RightPanel: ({ selection }: { selection: string | null }) => <div data-test-selection={selection ?? ""}>Ploča za test</div> }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let width = 400;
const listeners = new Set<() => void>();
/** A window resize: every media query listener hears the change, as in a browser. */
const resize = (to: number) => act(() => { width = to; for (const listener of listeners) listener(); });
beforeAll(() => {
  window.matchMedia = ((query: string) => {
    const max = Number(/max-width:\s*(\d+)px/.exec(query)?.[1] ?? Infinity);
    return { get matches() { return width <= max; }, media: query,
      addEventListener(_: string, listener: () => void) { listeners.add(listener); },
      removeEventListener(_: string, listener: () => void) { listeners.delete(listener); },
      addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false };
  }) as unknown as typeof window.matchMedia;
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
});

const roots: Root[] = [];
afterEach(() => {
  act(() => { while (roots.length) roots.pop()!.unmount(); });
  document.body.innerHTML = "";
  localStorage.clear();
});

function mount(newComment?: () => void) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  act(() => root.render(<EditorPanelLayout readOnly={!!newComment} rightSections={newComment ? { mentorTab: false, newComment } : undefined} header={<span>Kolegij za test</span>} tools={<span>Alati za test</span>} status={null} title="Seminar za test">
    <div contentEditable suppressContentEditableWarning>Tekst za test.</div>
  </EditorPanelLayout>));
}

const dock = () => document.querySelector<HTMLElement>("nav[data-student-dock]");
const part = (name: string) => document.querySelector<HTMLButtonElement>(`[data-dock="${name}"]`)!;
const current = () => document.querySelector("[data-dock][aria-current]")?.getAttribute("data-dock");
const openDialog = () => document.querySelector("dialog[open]");
// The sheet is a modal dialog over the dock (a real browser makes the dock inert under it), so it is closed between picks.
const closeSheet = () => act(() => openDialog()!.querySelector<HTMLButtonElement>('button[aria-label="Zatvori panel"]')!.click());

describe("StudentDock (STUD-1)", () => {
  it("is there at 760 px and below, with its five parts, and not on a wider window", () => {
    width = 760;
    mount();
    expect(dock()?.getAttribute("aria-label")).toBe("Dijelovi radnog prostora");
    expect([...dock()!.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Sadržaj", "Izvori", "Piši", "Mentor", "Provjera"]);
    expect(current()).toBe("write");
    act(() => roots.pop()!.unmount());
    width = 761;
    mount();
    expect(dock()).toBeNull();
  });

  it("keeps the mentor composer separate from the list on the page and in the phone sheet", () => {
    width = 320;
    const comment = vi.fn();
    mount(comment);
    expect([...dock()!.querySelectorAll("button")].map(b => b.textContent)).toEqual(["Sadržaj", "Izvori", "Komentar", "Komentari", "Provjera"]);
    expect(part("comment").hasAttribute("aria-current")).toBe(false);
    act(() => part("comment").click());
    expect(comment).toHaveBeenCalledTimes(1);
    act(() => part("mentor").click());
    expect(openDialog()?.querySelector("[data-test-selection]")?.getAttribute("data-test-selection")).toBe("comments");
    act(() => openDialog()!.querySelector<HTMLButtonElement>('[data-dock="comment"]')!.click());
    expect(comment).toHaveBeenCalledTimes(2);
  });

  it("opens the structure drawer from Sadržaj and the panel's group from Izvori, Mentor and Provjera", () => {
    width = 400;
    mount();
    act(() => part("contents").click());
    expect(openDialog()?.textContent).toContain("Struktura za test");
    expect(current()).toBe("contents");
    closeSheet();
    expect(current()).toBe("write");
    for (const [name, group] of [["sources", "sources"], ["mentor", "comments"], ["check", "review"]] as const) {
      act(() => part(name).click());
      expect(openDialog()?.querySelector("[data-test-selection]")?.getAttribute("data-test-selection")).toBe(group);
      expect(current()).toBe(name);
      closeSheet();
    }
  });

  it("stays in sight on the open sheet, where it switches the part without closing first", async () => {
    width = 400;
    mount();
    act(() => part("sources").click());
    const inSheet = (name: string) => openDialog()!.querySelector<HTMLButtonElement>(`[data-student-dock="sheet"] [data-dock="${name}"]`)!;
    expect(inSheet("sources").getAttribute("aria-current")).toBe("true");
    act(() => inSheet("check").click());
    expect(openDialog()?.querySelector("[data-test-selection]")?.getAttribute("data-test-selection")).toBe("review");
    expect(inSheet("check").getAttribute("aria-current")).toBe("true");
    act(() => inSheet("contents").click());
    expect(openDialog()?.textContent).toContain("Struktura za test");
    closeSheet();
    act(() => part("mentor").click());
    act(() => inSheet("write").click());
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(openDialog()).toBeNull();
    expect(document.activeElement?.getAttribute("contenteditable")).toBe("true");
  });

  it("leaves the screen to the text in focus mode", () => {
    width = 400;
    mount();
    act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: ".", ctrlKey: true })); });
    expect(dock()).toBeNull();
    act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Escape" })); });
    expect(dock()).not.toBeNull();
  });

  it("puts the side panel in the bottom sheet on a phone, whatever right layout is chosen", () => {
    for (const mobile of ["same", "a", "b", "c"]) {
      localStorage.setItem("ductura.editor.panel-layouts", JSON.stringify({ left: { layout: "a", mobile: "c" }, right: { layout: "b", mobile } }));
      width = 400;
      mount();
      act(() => part("check").click());
      expect(openDialog()?.parentElement?.className).toMatch(/bottomDrawer/);
      expect(openDialog()?.querySelector("[data-test-selection]")?.getAttribute("data-test-selection")).toBe("review");
      act(() => roots.pop()!.unmount());
      document.body.innerHTML = "";
    }
  });

  it("has no button for a group switched off in Prilagodi desni panel", () => {
    localStorage.setItem("ductura.editor.panel-layouts", JSON.stringify({ left: { layout: "a", mobile: "c" }, right: { layout: "a", mobile: "same", hideGroups: ["sources", "review"] } }));
    width = 400;
    mount();
    expect([...dock()!.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Sadržaj", "Piši", "Mentor"]);
  });

  it("leaves when the window grows past 760 px and the panel is no longer a bottom sheet", () => {
    width = 400;
    mount();
    expect(dock()).not.toBeNull();
    resize(900);
    expect(dock()).toBeNull();
    act(() => document.querySelector<HTMLButtonElement>('button[aria-label="Bočni panel"]')!.click());
    expect(openDialog()?.parentElement?.className ?? "").not.toMatch(/bottomDrawer/);
    resize(400);
    expect(dock()).not.toBeNull();
  });

  it("stays in sight while the text has the focus (the package keeps its dock while typing)", () => {
    width = 900;
    mount();
    act(() => document.querySelector<HTMLElement>('main [contenteditable="true"]')!.focus());
    resize(400);
    expect(dock()).not.toBeNull();
    expect(document.querySelector('[role="toolbar"][aria-label="Brzi alati"]')).toBeNull();
  });

  it("closes the drawers from Piši and moves the focus into the text, the dock stays", () => {
    width = 400;
    mount();
    act(() => part("write").click());
    expect(openDialog()).toBeNull();
    expect(document.activeElement?.getAttribute("contenteditable")).toBe("true");
    expect(dock()).not.toBeNull();
  });
});
