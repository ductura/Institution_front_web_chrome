// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CommandPalette } from "./CommandPalette";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has no modal dialog; opening it only marks it open.
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.replaceChildren(); });

function show(props: { title?: string; emptyText?: string }) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<CommandPalette open commands={[]} onRun={() => undefined} onClose={() => undefined} {...props} />));
}

describe("command palette words", () => {
  it("keeps the editor's words by default", () => {
    show({});
    expect(document.querySelector('[role="listbox"]')?.getAttribute("aria-label")).toBe("Naredbe");
    expect(document.body.textContent).toContain("Nema takve naredbe.");
  });
  it("takes a title and an empty line from the host (STU-PRETRAGA)", () => {
    show({ title: "Pretraga", emptyText: "Ništa ne odgovara upitu." });
    expect(document.querySelector('[role="listbox"]')?.getAttribute("aria-label")).toBe("Pretraga");
    expect(document.body.textContent).toContain("Pretraga");
    expect(document.body.textContent).toContain("Ništa ne odgovara upitu.");
    expect(document.body.textContent).not.toContain("Naredbe");
  });
});

describe("command palette navigation", () => {
  it("keeps the highlighted command when another result arrives above it", () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const runs: string[] = [];
    const render = (ids: string[]) => act(() => root!.render(
      <CommandPalette open rememberRecent={false} commands={ids.map((id) => ({ id, label: id, group: "Stranice" }))}
        onClose={() => undefined} onRun={(id) => runs.push(id)} />,
    ));
    render(["A", "B"]);
    const field = host.querySelector("input")!;
    expect(document.activeElement).toBe(field);
    const press = (key: string) => act(() => { field.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })); });
    press("ArrowDown");
    render(["C", "A", "B"]);
    expect(document.getElementById(field.getAttribute("aria-activedescendant")!)?.textContent).toBe("B");
    press("Enter");
    expect(runs).toEqual(["B"]);
  });

  it("can close without a hardware keyboard or choosing a result", () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const events: string[] = [];
    act(() => root!.render(<CommandPalette open commands={[{ id: "a", label: "A", group: "Stranice" }]}
      onClose={() => events.push("close")} onRun={(id) => events.push(id)} />));
    act(() => host.querySelector<HTMLButtonElement>('button[aria-label="Zatvori pretragu"]')!.click());
    expect(events).toEqual(["close"]);
  });
});

it("fits the whole search dialog to a keyboard resize and pan, then stops observing", () => {
  const viewport = Object.assign(new EventTarget(), { height: 640, offsetTop: 0, scale: 1 });
  vi.stubGlobal("visualViewport", viewport);
  try {
    show({});
    const dialog = document.querySelector("dialog")!;
    expect(dialog.style.getPropertyValue("--palette-height")).toBe("640px");
    viewport.height = 230;
    viewport.dispatchEvent(new Event("resize"));
    expect(dialog.style.getPropertyValue("--palette-height")).toBe("230px");
    viewport.offsetTop = 42;
    viewport.dispatchEvent(new Event("scroll"));
    expect(dialog.style.getPropertyValue("--palette-top")).toBe("42px");
    act(() => root!.render(null));
    viewport.offsetTop = 0;
    viewport.dispatchEvent(new Event("scroll"));
    expect(dialog.style.getPropertyValue("--palette-top")).toBe("42px");
  } finally {
    vi.unstubAllGlobals();
  }
});

it("filters the complete shell index before limiting results and keeps the selected layout",()=>{
  root=createRoot(document.body.appendChild(document.createElement("div")));
  const commands=Array.from({length:16},(_,i)=>({id:String(i),label:"Stavka "+i,group:i===15?"Kolegiji":"Zadaci"}));
  act(()=>root!.render(<CommandPalette browse open commands={commands} rememberRecent={false} onClose={()=>undefined} onRun={()=>undefined}/>));
  const select=(label:string)=>act(()=>Array.from(document.querySelectorAll("button")).find(b=>b.textContent===label)!.click());
  select("Mreža");
  select("Kolegiji");
  expect(document.querySelectorAll("[role=option]")).toHaveLength(1);
  expect(document.querySelector("[role=option]")?.textContent).toBe("Stavka 15");
  expect(document.querySelector("[role=listbox]")?.getAttribute("data-layout")).toBe("Mreža");
  select("Sve");
  expect(document.querySelectorAll("[role=option]")).toHaveLength(16);
});

it("keeps a single named X and slides between the three search views", () => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root!.render(<CommandPalette browse open commands={[]} onClose={() => undefined} onRun={() => undefined} />));
  const group = document.querySelector('[aria-label="Prikaz stranica"]')!;
  expect(document.querySelectorAll("dialog button[data-dismiss]")).toHaveLength(1);
  expect(document.querySelector("dialog button[data-dismiss]")?.textContent).toBe("");
  for (const name of ["Mreža", "Popis", "Kompaktno"]) {
    const button = group.querySelector<HTMLButtonElement>('button[aria-label="' + name + '"]')!;
    act(() => button.click());
    expect(button.querySelector("svg")).not.toBeNull();
    expect(group.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1);
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(group.hasAttribute("data-slide")).toBe(true);
  }
});
