// @vitest-environment jsdom
// STUD-4: the right panel's five tabs in the student package's order, the arrow keys, and the Mentor tab's filter and foot.
import { Editor } from "@tiptap/core";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";
import { WorkspaceDocument } from "../experience/WorkspaceDocument";
import { RightPanel } from "./RightPanel";

vi.mock("../LocalDocument", () => ({ useLocalEditor: () => null, useLocalEditorIfAny: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
const host = document.createElement("div");
document.body.append(host);
afterEach(() => { act(() => root?.unmount()); root = null; host.replaceChildren(); });

const cards = <ul className="list">
  <li data-cid="a">Otvorena</li>
  <li data-cid="b" data-resolved="">Riješena</li>
</ul>;
const render = (selection: string | null = null) => {
  const picked: Array<string | null> = [];
  root = createRoot(host);
  act(() => root!.render(<RightPanel layout="a" drawer={false} settings={null} selection={selection as never} onSelect={(g) => { picked.push(g); }}
    groups={["sources", "comments", "review", "work", "assistant"]}
    sections={{ comments: cards, sources: <p>Izvori</p>, review: <p>Pregled</p>, work: <p>Rad</p>, assistant: <p>Pomoćnik</p> }} />));
  return picked;
};
const tabs = () => [...host.querySelectorAll<HTMLElement>('[role="tab"]')];

describe("RightPanel tabs (STUD-4)", () => {
  it("shows Mentor, Izvori, Pregled, Rad and Pomoćnik in that order whatever order the groups come in", () => {
    render();
    expect(tabs().map((tab) => tab.textContent?.replace(/\d+$/, ""))).toEqual(["Mentor", "Izvori", "Pregled", "Rad", "Pomoćnik"]);
    expect(tabs()[0]!.getAttribute("aria-selected")).toBe("true");
  });

  it("moves with the arrow keys and tells the page", () => {
    const picked = render();
    act(() => { tabs()[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); });
    expect(picked).toEqual(["sources"]);
    expect(tabs()[1]!.getAttribute("aria-selected")).toBe("true");
  });

  it("keeps every panel mounted and hides the closed ones", () => {
    render();
    const panels = [...host.querySelectorAll<HTMLElement>('[role="tabpanel"]')];
    expect(panels).toHaveLength(5);
    expect(panels.filter((panel) => !panel.hidden)).toHaveLength(1);
  });

  it("filters the cards of the Mentor tab by state and counts them", () => {
    render();
    const filter = (name: string) => [...host.querySelectorAll<HTMLButtonElement>(".mentor-tab__filter")].find((button) => button.textContent?.startsWith(name))!;
    expect(host.querySelector("[data-mentor-tab]")!.getAttribute("data-show")).toBe("open");
    expect(filter("Otvoreno").textContent).toBe("Otvoreno1");
    expect(filter("Riješeno").textContent).toBe("Riješeno1");
    expect(filter("Sve").textContent).toBe("Sve2");
    act(() => filter("Riješeno").click());
    expect(host.querySelector("[data-mentor-tab]")!.getAttribute("data-show")).toBe("solved");
    expect(filter("Riješeno").getAttribute("aria-pressed")).toBe("true");
    const foot = host.querySelector(".mentor-tab__foot")!;
    expect(foot.textContent).toContain("1 tema");
    act(() => filter("Sve").click());
    expect(foot.textContent).toContain("2 teme");
    act(() => filter("Otvoreno").click());
    expect(foot.textContent).toContain("1 tema");
  });

  it("puts no settings button at the end of the tabs or hidden in the Mentor tab, and the open count only in the tab's name", () => {
    root = createRoot(host);
    act(() => root!.render(<RightPanel layout="a" drawer={false} settings={<button type="button">Postavke panela</button>} selection={null as never} onSelect={() => undefined}
      groups={["sources", "comments"]} sections={{ comments: cards, sources: <p>Izvori</p> }} />));
    // The Mentor tab's "⋯" window asks for the dialog, which stands outside the panel (EditorPanelLayout.dom.test.tsx).
    expect(host.textContent).not.toContain("Postavke panela");
    const mentor = tabs()[0]!;
    expect(mentor.querySelector(".panel-tabs__count")).toBeNull();
    expect(mentor.textContent).toBe("Mentor");
  });

  it("drops the generic panel title when the group has its own heading and keeps the region's name", async () => {
    const view = (review: ReactNode) => {
      root = createRoot(host);
      act(() => root!.render(<RightPanel layout="c" drawer={false} settings={null} selection="review" onSelect={() => undefined}
        groups={["comments", "review"]} sections={{ comments: <p>K</p>, review: review }} />));
    };
    view(<div><h3>Provjera</h3><p>Sadržaj</p></div>);
    await act(() => Promise.resolve());
    const region = host.querySelector<HTMLElement>('[data-panel-content]')!;
    expect(region.getAttribute("role")).toBe("region");
    expect(region.getAttribute("aria-label")).toBe("Pregled");
    expect(region.querySelector<HTMLElement>("[data-panel-title]")!.hidden).toBe(true);
    act(() => root?.unmount()); host.replaceChildren();
    view(<p>Samo tekst</p>);
    await act(() => Promise.resolve());
    expect(host.querySelector<HTMLElement>("[data-panel-title]")!.hidden).toBe(false);
  });
});


describe("RightPanel icon-strip host", () => {
  it("can collapse beside the manuscript and keeps the selected group open in a drawer", () => {
    root = createRoot(host);
    const pick = vi.fn();
    const show = (drawer: boolean) => act(() => root!.render(<RightPanel layout="c" drawer={drawer} settings={null}
      selection="review" onSelect={pick} groups={["comments", "review"]} sections={{ comments: cards, review: <p>Ogledni pregled</p> }} />));
    show(false);
    expect(host.querySelector('[data-layout="c"]')?.getAttribute("data-drawer")).toBe("false");
    act(() => host.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')!.click());
    expect(pick).toHaveBeenLastCalledWith(null);
    show(true);
    expect(host.querySelector('[data-layout="c"]')?.getAttribute("data-drawer")).toBe("true");
    act(() => host.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')!.click());
    expect(pick).toHaveBeenLastCalledWith("review");
  });
});

it("keeps the context title and first sentences inside the selected H1 or H2 on the sheet", () => {
  const heading = (level: number, text: string) => ({ type: "heading", attrs: { level }, content: [{ type: "text", text }] });
  const paragraph = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
  const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV2(), content: {
    type: "doc", content: [
      heading(1, "Uvod"), paragraph("Uvodni tekst."),
      heading(2, "Cilj"), paragraph("Cilj rada. Druga rečenica."),
      heading(1, "Metoda"), paragraph("Usporedba izvora."),
    ],
  } });
  try {
    root = createRoot(host);
    act(() => root!.render(<WorkspaceDocument.Provider value={editor}>
      <RightPanel layout="b" sheet drawer settings={null} selection={null} onSelect={() => undefined} />
    </WorkspaceDocument.Provider>));
    const check = (title: string, line: string) => {
      expect(host.querySelector("[data-panel-content] strong")?.textContent).toBe(title);
      expect([...host.querySelectorAll("details li")].map(li => li.textContent)).toEqual([line]);
    };
    const moveTo = (index: number) => {
      const offset = editor.state.doc.resolve(0).posAtIndex(index);
      act(() => { editor.commands.setTextSelection(offset + 1); });
    };
    check("1. Uvod", "Uvodni tekst.");
    moveTo(2);
    check("1.1. Cilj", "Cilj rada.");
    moveTo(4);
    check("2. Metoda", "Usporedba izvora.");
  } finally {
    act(() => root?.unmount());
    root = null;
    editor.destroy();
  }
});
