// @vitest-environment jsdom
// ED-112: the layout answers Ctrl+\ and the palette's request, wide (the rail) and narrow (its drawer).
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { EditorPanelLayout } from "./EditorPanelLayout";

// The sides' contents read the local document; this test is about the frame around them.
vi.mock("./LeftPanel", () => ({ LeftPanel: () => <nav>Izmišljena struktura</nav> }));
vi.mock("./RightPanel", () => ({ RightPanel: () => <div>Izmišljena ploča<textarea aria-label="Izmišljeni odgovor" /></div> }));
import { onRevealSection, requestRevealSection } from "./reveal-section";
import { requestStructureRail } from "./structure-rail";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let width = 1440;
beforeAll(() => {
  window.matchMedia = ((query: string) => {
    const max = Number(/max-width:\s*(\d+)px/.exec(query)?.[1] ?? Infinity);
    return { matches: width <= max, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
      onchange: null, dispatchEvent: () => false };
  }) as typeof window.matchMedia;
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
});

const roots: Root[] = [];
afterEach(() => {
  act(() => { while (roots.length) roots.pop()!.unmount(); });
  document.body.innerHTML = "";
  localStorage.clear();
});

function mount(headerNote?: ReactNode) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  act(() => root.render(<EditorPanelLayout header={<span>Izmišljeni kolegij</span>} headerNote={headerNote} tools={<span>Izmišljeni alati</span>} status={null}
    title="Izmišljeni seminar">
    <p>Izmišljen tekst.</p>
  </EditorPanelLayout>));
}

const toggle = () => document.querySelector<HTMLButtonElement>('button[aria-label="Struktura rada"]')!;
const rail = () => document.querySelector('aside[aria-label="Struktura rada"]');
const press = (init: KeyboardEventInit) => act(() => {
  document.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }));
});

it("keeps a header note in its own chrome row at a narrow width", () => {
  width = 390;
  mount(<p data-test-note="">Izmišljena napomena.</p>);
  const note = document.querySelector("[data-test-note]")!.parentElement!;
  expect(note.hasAttribute("data-editor-chrome")).toBe(true);
  expect(note.previousElementSibling?.textContent).toContain("Izmišljeni kolegij");
  expect(note.nextElementSibling?.textContent).toContain("Izmišljeni alati");
  press({ key: ".", ctrlKey: true });
  expect(note.parentElement?.getAttribute("data-focus")).toBe("true");
  press({ key: "Escape" });
  expect(note.parentElement?.getAttribute("data-focus")).toBe("false");
});

describe("EditorPanelLayout: skip target (ED-CIJELI)", () => {
  it("has the sheet area the root layout's one skip link leads to, and no second link", () => {
    width = 1440;
    mount();
    expect(document.querySelector("main#sadrzaj")).not.toBeNull();
    expect(document.querySelector('a[href="#sadrzaj"]')).toBeNull();
  });
});

describe("EditorPanelLayout: Struktura rada (ED-112)", () => {
  it("Ctrl+\\ hides the rail and shows it again; the button says so and names its keys", () => {
    width = 1440;
    mount();
    expect(toggle().getAttribute("aria-keyshortcuts")).toBe("Control+\\ Meta+\\");
    expect(rail()).not.toBeNull();
    press({ key: "\\", code: "Backslash", ctrlKey: true });
    expect(rail()).toBeNull();
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    press({ key: "\\", code: "Backslash", ctrlKey: true });
    expect(rail()).not.toBeNull();
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
  });

  it("a request to reveal a section shows the hidden rail, then repeats the request for the panel that mounts", async () => {
    width = 1440;
    mount();
    press({ key: "\\", code: "Backslash", ctrlKey: true });
    expect(rail()).toBeNull();
    const ids: string[] = [];
    await act(async () => { requestRevealSection("stash"); });
    const stop = onRevealSection((id) => ids.push(id));
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
    stop();
    expect(rail()).not.toBeNull();
    expect(ids).toEqual(["stash"]);
  });

  it("a request to reveal a section opens the closed drawer on a narrow screen", async () => {
    width = 1000;
    mount();
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    await act(async () => { requestRevealSection("stash"); });
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
  });

  it("the palette's request does the same", () => {
    width = 1440;
    mount();
    act(() => requestStructureRail());
    expect(rail()).toBeNull();
    act(() => requestStructureRail());
    expect(rail()).not.toBeNull();
  });

  it("in focus mode it leaves focus mode and shows the structure", () => {
    width = 1440;
    mount();
    press({ key: "\\", code: "Backslash", ctrlKey: true });
    expect(rail()).toBeNull();
    press({ key: ".", ctrlKey: true });
    expect(document.querySelector('[data-focus="true"]')).not.toBeNull();
    press({ key: "\\", code: "Backslash", ctrlKey: true });
    expect(document.querySelector('[data-focus="true"]')).toBeNull();
    expect(rail()).not.toBeNull();
  });

  it("on a narrow screen it opens the drawer and closes it again, but leaves another dialog's key alone", () => {
    width = 1000;
    mount();
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    press({ key: "\\", code: "Backslash", ctrlKey: true });
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
    press({ key: "\\", code: "Backslash", ctrlKey: true });
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    const other = document.createElement("dialog");
    document.body.append(other);
    other.showModal();
    const modal = other.matches(":modal");
    press({ key: "\\", code: "Backslash", ctrlKey: true });
    // jsdom may not know :modal; where it does, the open dialog keeps the key.
    expect(toggle().getAttribute("aria-expanded")).toBe(modal ? "false" : "true");
  });
});

describe("EditorPanelLayout: the pair of side buttons (ED-PANEL-PREKIDAC)", () => {
  const panelToggle = () => document.querySelector<HTMLButtonElement>('button[aria-label="Bočni panel"]')!;
  // The shown panel: a hidden one stays in the page with `hidden` (see the unsent-reply test below).
  const panel = () => document.querySelector('aside[aria-label="Bočni panel"]:not([hidden])');

  it("stand at both ends of the bar at every width, mirrored, each naming its keys", () => {
    for (const at of [1440, 1250, 1050, 400]) {
      width = at;
      mount();
      const buttons = [...document.querySelectorAll<HTMLButtonElement>("button[data-side-toggle]")];
      expect(buttons.map((button) => button.dataset.sideToggle)).toEqual(["left", "right"]);
      expect(panelToggle().getAttribute("aria-keyshortcuts")).toBe("Control+Shift+\\ Meta+Shift+\\");
      act(() => { while (roots.length) roots.pop()!.unmount(); });
      document.body.innerHTML = "";
    }
  });

  it("on a wide window the right button hides the side panel and shows it again", () => {
    width = 1440;
    mount();
    expect(panel()).not.toBeNull();
    expect(panelToggle().getAttribute("aria-expanded")).toBe("true");
    act(() => panelToggle().click());
    expect(panel()).toBeNull();
    expect(panelToggle().getAttribute("aria-expanded")).toBe("false");
    act(() => panelToggle().click());
    expect(panel()).not.toBeNull();
  });

  it("hiding the side panel keeps it mounted, so an unsent reply is still there when it is shown again", () => {
    width = 1440;
    mount();
    const reply = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Izmišljeni odgovor"]')!;
    reply.value = "Izmišljeni neposlani odgovor";
    act(() => panelToggle().click());
    expect(panel()).toBeNull();
    expect(reply.isConnected).toBe(true);
    expect(reply.closest("aside")?.hidden).toBe(true);
    act(() => panelToggle().click());
    expect(document.querySelector('textarea[aria-label="Izmišljeni odgovor"]')).toBe(reply);
    expect(reply.value).toBe("Izmišljeni neposlani odgovor");
  });

  it("Ctrl+Shift+\\ hides and shows the side panel and leaves the structure alone", () => {
    width = 1440;
    mount();
    press({ key: "|", code: "Backslash", ctrlKey: true, shiftKey: true });
    expect(panel()).toBeNull();
    expect(rail()).not.toBeNull();
    press({ key: "|", code: "Backslash", ctrlKey: true, shiftKey: true });
    expect(panel()).not.toBeNull();
  });

  it("the browser keeps what was hidden, so the work opens as the student left it", () => {
    width = 1440;
    mount();
    act(() => toggle().click());
    act(() => panelToggle().click());
    act(() => { while (roots.length) roots.pop()!.unmount(); });
    document.body.innerHTML = "";
    mount();
    expect(rail()).toBeNull();
    expect(panel()).toBeNull();
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
  });

  it("on a narrow screen the right button opens the panel's drawer", () => {
    width = 1000;
    mount();
    expect(panelToggle().getAttribute("aria-expanded")).toBe("false");
    act(() => panelToggle().click());
    expect(panelToggle().getAttribute("aria-expanded")).toBe("true");
  });
});

describe("ED-FOKUS-TELEFON", () => {
  const bar = () => document.querySelector<HTMLElement>("[data-phone-bar]");
  const action = (key: string) => document.querySelector<HTMLButtonElement>(`[data-phone-action="${key}"]`)!;

  it("on a phone the bottom bar has five labelled buttons; on a wider screen there is no bar", () => {
    width = 400;
    mount();
    expect(Array.from(bar()!.querySelectorAll("button")).map((b) => b.textContent)).toEqual(["Struktura", "Alati", "Umetni", "Komentari", "Panel"]);
    act(() => { while (roots.length) roots.pop()!.unmount(); });
    document.body.innerHTML = "";
    width = 700;
    mount();
    expect(bar()).toBeNull();
  });

  it("Struktura and Panel open their drawers full screen with a close named Zatvori", () => {
    width = 400;
    mount();
    act(() => action("structure").click());
    const left = document.querySelector('dialog[data-drawer-side="left"]')!;
    expect(left.parentElement?.className).toContain("phoneDrawer");
    expect(left.querySelector('button[aria-label="Zatvori"]')).not.toBeNull();
    act(() => left.querySelector<HTMLButtonElement>('button[aria-label="Zatvori"]')!.click());
    expect(document.querySelector('dialog[data-drawer-side="left"]')).toBeNull();
    act(() => action("panel").click());
    expect(document.querySelector('dialog[data-drawer-side="right"] button[aria-label="Zatvori"]')).not.toBeNull();
  });

  it("Komentari asks for the comments group, Alati and Umetni press the toolbar's own buttons", () => {
    width = 400;
    mount();
    const asked: unknown[] = [];
    document.addEventListener("ductura:open-panel", (e) => asked.push((e as CustomEvent).detail));
    act(() => action("comments").click());
    expect(asked).toEqual(["comments"]);
    const host = document.createElement("div");
    host.setAttribute("data-student-tools", "");
    host.innerHTML = '<button data-toolbar-action="more">Više</button><button data-tool="insert">Umetni</button>';
    document.body.append(host);
    const rect = () => [{}] as unknown as DOMRectList;
    host.querySelectorAll("button").forEach((b) => { b.getClientRects = rect; });
    const pressed: string[] = [];
    host.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => pressed.push(b.textContent ?? "")));
    act(() => action("tools").click());
    act(() => action("insert").click());
    expect(pressed).toEqual(["Više", "Umetni"]);
  });

  it("focus mode hides the bar and offers a visible 'Izađi iz fokusa' that Esc and Ctrl+. also do", () => {
    width = 400;
    mount();
    press({ key: ".", ctrlKey: true });
    expect(bar()).toBeNull();
    const exit = Array.from(document.querySelectorAll("button")).find((b) => b.textContent === "Izađi iz fokusa");
    expect(exit).toBeDefined();
    press({ key: "Escape" });
    expect(document.querySelector('[data-focus="true"]')).toBeNull();
    expect(bar()).not.toBeNull();
    press({ key: ".", ctrlKey: true });
    expect(document.querySelector('[data-focus="true"]')).not.toBeNull();
    act(() => Array.from(document.querySelectorAll("button")).find((b) => b.textContent === "Izađi iz fokusa")!.click());
    expect(document.querySelector('[data-focus="true"]')).toBeNull();
  });
});