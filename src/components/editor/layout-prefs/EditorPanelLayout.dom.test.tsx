// @vitest-environment jsdom
// ED-112: the layout answers Ctrl+\ and the palette's request, wide (the rail) and narrow (its drawer).
import { act, useContext, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ContentsMenuSlot } from "./contents-menu";
import { EditorPanelLayout } from "./EditorPanelLayout";
import { setSplitOpen, splitIsOpen } from "../split/split-open";

// The outline is independent of panel visibility. Keep the real right panel so
// these checks also catch a hidden group's contents being unmounted.
vi.mock("./LeftPanel", () => ({ LeftPanel: () => <nav>Ogledna struktura</nav> }));
import { FocusModeState, requestFocusMode, toggleFocusMode } from "./focus-mode";
import { requestPanel } from "./open-panel";
import { requestPanelSettings } from "./panel-settings-request";
import { DEFAULT_PREFERENCES, readPreferences, writePreferences, type LayoutPreferences } from "./preferences";
import { onRevealSection, requestRevealSection } from "./reveal-section";
import { readVisibility, sideChoices, writeVisibility } from "./side-visibility";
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

function DraftReply() {
  const [draft, setDraft] = useState("");
  return <textarea aria-label="Ogledni odgovor" value={draft} onChange={(event) => setDraft(event.currentTarget.value)} />;
}

function mount(headerNote?: ReactNode, student = false, split?: ReactNode) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  act(() => root.render(<EditorPanelLayout header={<span>Ogledni kolegij</span>} headerNote={headerNote} tools={<span>Ogledni alati</span>} status={null}
    title="Ogledni seminar" toolsInHeader={student} leftSections={student ? { workTitle: "Ogledni seminar" } : undefined}
    rightSections={{ comments: <DraftReply /> }} split={split}>
    <p>Ogledni tekst.</p>
  </EditorPanelLayout>));
}

const toggle = () => document.querySelector<HTMLButtonElement>('button[aria-label="Struktura rada"]')!;
const rail = () => document.querySelector('aside[aria-label="Struktura rada"]');
const press = (init: KeyboardEventInit) => act(() => {
  document.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }));
});

describe("EditorPanelLayout: requested hidden groups", () => {
  const savedHidden: LayoutPreferences = {
    left: { ...DEFAULT_PREFERENCES.left },
    right: { ...DEFAULT_PREFERENCES.right, hideGroups: ["sources", "comments"] },
  };
  const tab = (group: string) => document.querySelector<HTMLButtonElement>(`[role="tab"][data-group="${group}"]`);
  const panelToggle = () => document.querySelector<HTMLButtonElement>('button[data-side-toggle="right"]')!;

  it("starts on a visible group without revealing saved-hidden Sources or Comments", () => {
    width = 1440;
    writePreferences(savedHidden);
    mount(undefined, true);
    expect(tab("sources")).toBeNull();
    expect(tab("comments")).toBeNull();
    expect(tab("work")?.getAttribute("aria-selected")).toBe("true");
    expect(readPreferences()).toEqual(savedHidden);
  });

  it("retains an unsent reply in requested hidden Comments across closing and changing tabs", () => {
    width = 1440;
    writePreferences(savedHidden);
    mount(undefined, true);
    expect(document.querySelector('textarea[aria-label="Ogledni odgovor"]')).toBeNull();

    act(() => requestPanel("comments"));
    expect(tab("comments")?.getAttribute("aria-selected")).toBe("true");
    const reply = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Ogledni odgovor"]')!;
    const text = "Ogledni odgovor koji još nije poslan";
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(reply, text);
      reply.dispatchEvent(new Event("input", { bubbles: true }));
    });

    act(() => panelToggle().click());
    expect(reply.isConnected).toBe(true);
    expect(reply.closest("aside")?.hidden).toBe(true);
    act(() => panelToggle().click());
    expect(reply.closest("aside")?.hidden).toBe(false);
    expect(document.querySelector('textarea[aria-label="Ogledni odgovor"]')).toBe(reply);
    expect(reply.value).toBe(text);

    act(() => tab("work")!.click());
    expect(document.getElementById("right-panel-comments")?.hidden).toBe(true);
    expect(document.querySelector('textarea[aria-label="Ogledni odgovor"]')).toBe(reply);
    act(() => panelToggle().click());
    act(() => panelToggle().click());
    act(() => tab("comments")!.click());
    expect(document.getElementById("right-panel-comments")?.hidden).toBe(false);
    expect(document.querySelector('textarea[aria-label="Ogledni odgovor"]')).toBe(reply);
    expect(reply.value).toBe(text);
    expect(tab("sources")).toBeNull();
    expect(readPreferences()).toEqual(savedHidden);
  });
});

it("keeps a header note in its own chrome row at a narrow width", () => {
  width = 390;
  mount(<p data-test-note="">Ogledna napomena.</p>);
  const note = document.querySelector("[data-test-note]")!.parentElement!;
  expect(note.hasAttribute("data-editor-chrome")).toBe(true);
  expect(note.previousElementSibling?.textContent).toContain("Ogledni kolegij");
  expect(note.nextElementSibling?.textContent).toContain("Ogledni alati");
  press({ key: ".", ctrlKey: true });
  expect(note.parentElement?.getAttribute("data-focus")).toBe("true");
  press({ key: "Escape" });
  expect(note.parentElement?.getAttribute("data-focus")).toBe("false");
});

describe("EditorPanelLayout: focus mode (ED-OGL-15)", () => {
  /** What the toolbar's focus button reads: the layout's state where it is drawn. */
  function Probe() {
    return <span data-probe={useContext(FocusModeState) ? "on" : "off"} />;
  }
  function mountWithProbe(student: boolean) {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    roots.push(root);
    act(() => root.render(<EditorPanelLayout header={<span>Ogledni kolegij</span>} tools={<Probe />} status={null} focusInTools
      title="Ogledni seminar" toolsInHeader={student} leftSections={student ? { workTitle: "Ogledni seminar" } : undefined}>
      <p>Ogledni tekst.</p>
    </EditorPanelLayout>));
  }
  const probe = () => document.querySelector("[data-probe]")?.getAttribute("data-probe");
  const exitButton = () => Array.from(document.querySelectorAll("button")).find((button) => button.textContent === "Izađi iz načina fokusa");

  it("the work layout keeps its tool row, with no separate exit, and one switch turns focus on and the next off", () => {
    width = 1440;
    mountWithProbe(true);
    act(() => toggleFocusMode());
    expect(document.querySelector('[data-work-experience][data-focus="true"] > [data-editor-tools]')).not.toBeNull();
    expect(probe()).toBe("on");
    expect(exitButton()).toBeUndefined();
    act(() => toggleFocusMode());
    expect(document.querySelector('[data-focus="true"]')).toBeNull();
    expect(probe()).toBe("off");
  });

  it("a plain request only turns it on, a named one sets it, and the layouts that hide the row keep their exit", () => {
    width = 1440;
    mountWithProbe(false);
    act(() => requestFocusMode());
    act(() => requestFocusMode());
    expect(document.querySelector('[data-focus="true"]')).not.toBeNull();
    expect(exitButton()).toBeDefined();
    act(() => requestFocusMode(document, false));
    expect(document.querySelector('[data-focus="true"]')).toBeNull();
  });

  it("Esc leaves focus mode first and marks the key as taken, so reading mode stays for the next Esc", () => {
    width = 1440;
    mountWithProbe(true);
    act(() => requestFocusMode());
    const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    act(() => { document.dispatchEvent(escape); });
    expect(escape.defaultPrevented).toBe(true);
    expect(probe()).toBe("off");
  });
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
    const reply = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Ogledni odgovor"]')!;
    reply.value = "Ogledni neposlani odgovor";
    act(() => panelToggle().click());
    expect(panel()).toBeNull();
    expect(reply.isConnected).toBe(true);
    expect(reply.closest("aside")?.hidden).toBe(true);
    act(() => panelToggle().click());
    expect(document.querySelector('textarea[aria-label="Ogledni odgovor"]')).toBe(reply);
    expect(reply.value).toBe("Ogledni neposlani odgovor");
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

  it("the second view of the work takes the panel's place, and asking for the panel closes the view (ED-POB-71)", () => {
    width = 1440;
    mount(undefined, false, <p data-second="">Drugi dio</p>);
    const reply = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Ogledni odgovor"]')!;
    reply.value = "Ogledni neposlani odgovor";
    act(() => setSplitOpen(true));
    expect(panel()).toBeNull();
    expect(panelToggle().getAttribute("aria-expanded")).toBe("false");
    // Between the text and the panel, in the order the person reads and tabs.
    expect(document.querySelector("main")!.nextElementSibling!.querySelector("[data-second]")).not.toBeNull();
    act(() => setSplitOpen(false));
    expect(panel()).not.toBeNull();
    for (const ask of [() => act(() => panelToggle().click()), () => press({ key: "|", code: "Backslash", ctrlKey: true, shiftKey: true })]) {
      act(() => setSplitOpen(true));
      ask();
      expect(splitIsOpen()).toBe(false);
      expect(panel()).not.toBeNull();
    }
    expect(document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Ogledni odgovor"]')!.value).toBe("Ogledni neposlani odgovor");
  });

  describe("the structure beside the second view", () => {
    const kept = () => localStorage.getItem("ductura.editor.sides.v1");
    const key = () => press({ key: "\\", code: "Backslash", ctrlKey: true });
    const drawn = () => [rail() !== null, toggle().getAttribute("aria-expanded")];
    const start = (at = 1440) => { width = at; mount(undefined, false, <p data-second="">Drugi dio</p>); };
    afterEach(() => act(() => setSplitOpen(false)));

    it("steps aside on opening and comes back on closing, without changing the kept choice", () => {
      start();
      act(() => setSplitOpen(true));
      expect(drawn()).toEqual([false, "false"]);
      expect(panel()).toBeNull();
      expect(kept()).toBeNull();
      act(() => setSplitOpen(false));
      expect(drawn()).toEqual([true, "true"]);
      expect(panel()).not.toBeNull();
      expect(kept()).toBeNull();
    });

    it("stays hidden after closing when it was hidden before", () => {
      start();
      act(() => toggle().click());
      act(() => setSplitOpen(true));
      act(() => setSplitOpen(false));
      expect(drawn()).toEqual([false, "false"]);
    });

    it.each([["the button", () => act(() => toggle().click())], ["the key", key]])("follows the person's own choice made with %s", (_name, ask) => {
      start();
      act(() => setSplitOpen(true));
      ask();
      expect(drawn()).toEqual([true, "true"]);
      expect(splitIsOpen()).toBe(true);
      ask();
      expect(drawn()).toEqual([false, "false"]);
      act(() => setSplitOpen(false));
      expect(drawn()).toEqual([false, "false"]);
      // Opened while the second view is there, it stays; the next opening makes it step aside again.
      act(() => setSplitOpen(true));
      ask();
      act(() => setSplitOpen(false));
      expect(drawn()).toEqual([true, "true"]);
      act(() => setSplitOpen(true));
      expect(drawn()).toEqual([false, "false"]);
      expect(JSON.parse(kept()!)).toEqual({ rail: true });
      expect(readVisibility()).toEqual({ rail: true, panel: true });
    });

    it("gives the focus to its button when it goes away with the focus in it", () => {
      start();
      for (const hide of [() => act(() => setSplitOpen(true)), key]) {
        const inside = rail()!.querySelector<HTMLElement>("nav")!;
        inside.tabIndex = 0;
        inside.focus();
        hide();
        expect(rail()).toBeNull();
        expect(document.activeElement).toBe(toggle());
        act(() => setSplitOpen(false));
      }
    });

    it("stays where it is while the second view is a drawer", () => {
      start(1120);
      act(() => setSplitOpen(true));
      expect(drawn()).toEqual([true, "true"]);
    });
  });

  it("on a narrow screen the right button opens the panel's drawer", () => {
    width = 1000;
    mount();
    expect(panelToggle().getAttribute("aria-expanded")).toBe("false");
    act(() => panelToggle().click());
    expect(panelToggle().getAttribute("aria-expanded")).toBe("true");
  });
});


describe("ED-STUD-LIST-VELICINA: initial A4 panel", () => {
  const panel = () => document.querySelector<HTMLElement>('aside[aria-label="Bočni panel"]')!;
  const togglePanel = () => document.querySelector<HTMLButtonElement>('[data-side-toggle="right"]')!;
  async function measure(pages: string, room: number) {
    const stage = document.querySelector<HTMLElement>("[data-work-scroll]")!;
    stage.style.padding = "0 20px";
    Object.defineProperties(stage, { clientWidth: { value: room + 40 }, offsetWidth: { value: room + 40 } });
    stage.getBoundingClientRect = () => new DOMRect(0, 0, room + 40, 900);
    await act(async () => { stage.querySelector("article")!.dataset.pages = pages; });
  }

  it.each([["a4", 793, true], ["a4", 794, false], ["paper", 700, false]] as const)(
    "starts %s with %i px of space, without saving a choice", async (pages, room, hidden) => {
      width = 1250;
      mount(undefined, true);
      await measure(pages, room);
      expect(panel().hidden).toBe(hidden);
      expect(sideChoices().panel).toBeUndefined();
      expect(togglePanel().getAttribute("aria-expanded")).toBe(String(!hidden));
    },
  );

  it("keeps a reply mounted and remembers only a deliberate panel toggle", async () => {
    width = 1250;
    mount(undefined, true);
    await measure("a4", 700);
    act(() => requestStructureRail());
    expect(sideChoices().panel).toBeUndefined();
    act(() => togglePanel().click());
    expect(sideChoices().panel).toBe(true);
    const reply = panel().querySelector("textarea")!;
    reply.value = "Nedovršen odgovor";
    act(() => togglePanel().click());
    expect(sideChoices().panel).toBe(false);
    act(() => togglePanel().click());
    expect(panel().querySelector("textarea")).toBe(reply);
    expect(reply.value).toBe("Nedovršen odgovor");
  });

  it.each([true, false])("honours a stored choice of %s", async (shown) => {
    width = 1250;
    writeVisibility({ rail: true, panel: shown });
    mount(undefined, true);
    await measure("a4", shown ? 700 : 900);
    expect(panel().hidden).toBe(!shown);
  });

  it("does not interrupt a reply when pagination arrives late", async () => {
    width = 1250;
    mount(undefined, true);
    panel().querySelector("textarea")!.focus();
    await measure("a4", 700);
    expect(panel().hidden).toBe(false);
  });
});

describe("EditorPanelLayout: shared continuous-work breakpoints", () => {
  it.each([921, 1050])("keeps the work panel beside the manuscript at %i px", (at) => {
    width = at;
    mount(undefined, true);
    expect(document.querySelector("[data-work-experience]")).not.toBeNull();
    const panel = document.querySelector<HTMLElement>('aside[aria-label="Bočni panel"]');
    expect(panel).not.toBeNull();
    const reply = panel!.querySelector<HTMLTextAreaElement>("textarea")!;
    reply.value = "Ogledni neposlani odgovor";
    const toggle = document.querySelector<HTMLButtonElement>('button[aria-label="Prikaži ili sakrij alate"]')!;
    act(() => toggle.click());
    expect(panel!.hidden).toBe(true);
    act(() => toggle.click());
    expect(panel!.hidden).toBe(false);
    expect(panel!.querySelector("textarea")).toBe(reply);
    expect(reply.value).toBe("Ogledni neposlani odgovor");
  });

  it("follows the sample work's thresholds: phone up to 760 px, right column from 921 px", async () => {
    const { WORK_EXPERIENCE_BREAKPOINTS } = await import("../experience/work-experience");
    expect(WORK_EXPERIENCE_BREAKPOINTS).toMatchObject({ panel: 920, phone: 760 });
  });

  it("moves the work panel into a drawer at 920 px", () => {
    width = 920;
    mount(undefined, true);
    expect(document.querySelector('aside[aria-label="Bočni panel"]')).toBeNull();
    const toggle = document.querySelector<HTMLButtonElement>('button[aria-label="Prikaži ili sakrij alate"]')!;
    act(() => toggle.click());
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(document.querySelector("dialog[open] textarea")).not.toBeNull();
  });
});

describe("EditorPanelLayout: the student's side buttons stand and are named as in the sample", () => {
  /** What the top bar draws from the slot. */
  function Menu() {
    const menu = useContext(ContentsMenuSlot);
    return menu && <button type="button" data-top-menu="" aria-expanded={menu.open} onClick={menu.toggle}>Sadržaj i alati</button>;
  }
  function mountWork(at: number, teacher = false) {
    width = at;
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    roots.push(root);
    act(() => root.render(<EditorPanelLayout header={<Menu />} tools={<span>Ogledni alati</span>} status={null} title="Ogledni seminar" toolsInHeader
      leftSections={{ workTitle: "Ogledni seminar" }} rightSections={teacher ? { mentorTab: false } : undefined}>
      <p>Ogledni tekst.</p>
    </EditorPanelLayout>));
  }
  const names = (selector: string) => [...document.querySelectorAll(selector)].map((button) => button.getAttribute("aria-label"));
  const menu = () => document.querySelector<HTMLButtonElement>("[data-top-menu]");

  it.each([1440, 1091])("at %i px both stand in the tool row and the top bar has no contents button", (at) => {
    mountWork(at);
    expect(names("[data-above-sheet] button[data-side-toggle]")).toEqual(["Prikaži ili sakrij sadržaj", "Prikaži ili sakrij alate"]);
    expect(menu()).toBeNull();
  });

  it.each([1090, 1050, 761])("at %i px the top bar opens the contents, and the focus returns to its button", (at) => {
    mountWork(at);
    expect(names("button[data-side-toggle]")).toEqual(["Prikaži ili sakrij alate"]);
    expect(menu()!.getAttribute("aria-expanded")).toBe("false");
    menu()!.focus();
    act(() => menu()!.click());
    expect(menu()!.getAttribute("aria-expanded")).toBe("true");
    expect(document.querySelector("dialog[open]")?.textContent).toContain("Ogledna struktura");
    act(() => document.querySelector<HTMLButtonElement>('dialog[open] button[aria-label="Zatvori panel"]')!.click());
    expect(document.querySelector("dialog[open]")).toBeNull();
    expect(document.activeElement).toBe(menu());
  });

  it("on a phone the tool row has neither: the bar's own button opens the contents and the dock the right panel", () => {
    mountWork(400);
    expect(names("button[data-side-toggle]")).toEqual(["Sadržaj i alati"]);
    expect(document.querySelector("[data-above-sheet] button[data-side-toggle]")).toBeNull();
    expect(menu()).toBeNull();
    act(() => document.querySelector<HTMLButtonElement>('[data-dock="mentor"]')!.click());
    expect(document.querySelector('dialog[open] [aria-selected="true"]')?.id).toBe("right-tab-comments");
  });

  it.each([1440, 1050, 400])("the teacher's live view keeps its pair and its names at %i px", (at) => {
    mountWork(at, true);
    expect(names("button[data-side-toggle]").sort()).toEqual(["Bočni panel", "Struktura rada"]);
    expect(menu()).toBeNull();
  });
});
describe("EditorPanelLayout: host restrictions take precedence over preferences", () => {
  function teacher(at: number) {
    width = at;
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    roots.push(root);
    return (sources: boolean) => act(() => root.render(
      <EditorPanelLayout title="Ogledni seminar" header={null} tools={<span>Čitanje</span>} toolsInHeader
        readOnly status={null} leftSections={{ workTitle: "Ogledni seminar" }}
        rightGroups={sources ? ["comments", "sources", "review", "work"] : ["comments", "review", "work"]}
        rightSections={{ mentorTab: false, comments: <DraftReply /> }}>
        <p>Ogledni tekst.</p>
      </EditorPanelLayout>));
  }

  const settings = () => document.querySelectorAll<HTMLButtonElement>('button[aria-label="Prilagodi desni panel"]');

  it("offers one settings button outside teacher comments and only configurable groups", () => {
    writePreferences({ ...DEFAULT_PREFERENCES, right: { ...DEFAULT_PREFERENCES.right, groups: ["comments", "sources", "review", "work", "assistant"] } });
    teacher(1440)(false);
    expect(settings()).toHaveLength(1);
    act(() => settings()[0]!.click());
    const dialog = document.querySelector("[data-panel-settings]")!;
    expect(dialog.textContent).toContain("Komentari");
    expect(dialog.textContent).not.toContain("Izvori");
    expect(dialog.textContent).not.toContain("Pomoćnik");
    expect(dialog.textContent).not.toContain("predaja");
    act(() => dialog.querySelector<HTMLButtonElement>('[aria-label="Pomakni dolje: Komentari"]')!.click());
    expect(readPreferences().right.groups).toEqual(["review", "sources", "comments", "work", "assistant"]);
  });

  it("removes a withdrawn group from both docks and keeps the selected tab and dock in sync", () => {
    const render = teacher(320);
    render(true);
    act(() => requestPanel("sources"));
    expect(document.querySelector('dialog [data-dock="sources"][aria-current="true"]')).not.toBeNull();
    render(false);
    expect(document.querySelector('[data-dock="sources"]')).toBeNull();
    expect(document.querySelector('dialog [data-dock="mentor"][aria-current="true"]')).not.toBeNull();
    expect(document.querySelector('dialog [aria-selected="true"]')?.id).toBe("right-tab-comments");
    expect(settings()).toHaveLength(1);
  });

  it("ignores unsupported requests without opening the drawer, but allows a hidden permitted group", () => {
    writePreferences({ ...DEFAULT_PREFERENCES, right: { ...DEFAULT_PREFERENCES.right, hideGroups: ["review"] } });
    teacher(390)(false);
    act(() => requestPanel("assistant"));
    act(() => requestPanel("sources"));
    expect(document.querySelector("dialog[open]")).toBeNull();
    act(() => requestPanel("review"));
    expect(document.querySelector('dialog [aria-selected="true"]')?.id).toBe("right-tab-review");
    expect(readPreferences().right.hideGroups).toEqual(["review"]);
  });
});

describe("EditorPanelLayout: the settings dialogs stand outside what can be hidden", () => {
  const dialog = () => document.querySelector("[data-panel-settings]")?.closest("dialog") ?? null;
  const choose = (value: string) => act(() => {
    const select = [...dialog()!.querySelectorAll("select")].find((x) => x.value === readPreferences().right.layout && [...x.options].length === 3)!;
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });

  it.each([["left", 1440], ["right", 1440], ["left", 400], ["right", 400]] as const)("a request for the %s side at %i px opens a dialog no ancestor hides", (side, at) => {
    width = at;
    mount(undefined, true);
    expect(dialog()).toBeNull();
    act(() => { expect(requestPanelSettings(side)).toBe(true); });
    expect(dialog()?.hasAttribute("open")).toBe(true);
    expect(dialog()!.closest("[hidden], details, aside, [role=tabpanel]")).toBeNull();
    act(() => { dialog()!.dispatchEvent(new Event("cancel", { bubbles: true, cancelable: true })); });
    expect(dialog()).toBeNull();
  });

  it("stays the same open dialog while the layout chosen in it draws the panel anew", () => {
    width = 1440;
    mount(undefined, true);
    act(() => { requestPanelSettings("right"); });
    const before = dialog();
    for (const layout of ["b", "c", "a"]) {
      choose(layout);
      expect(readPreferences().right.layout).toBe(layout);
      expect(document.querySelector("[data-panel-scroll]")!.parentElement!.getAttribute("data-layout")).toBe(layout);
      expect(dialog()).toBe(before);
    }
  });
});
