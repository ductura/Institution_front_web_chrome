// @vitest-environment jsdom
import axe from "axe-core";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToolRing, type RingItem, type RingOpen } from "./ToolRing";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const sample = { text: "Aa" };
const ITEMS: RingItem[] = [
  { id: "bold", label: "Podebljano", sample, checked: true },
  { id: "italic", label: "Kurziv", sample, checked: false },
  { id: "list", label: "•  Popis", name: "Popis", sample, items: [{ id: "bullets", label: "Točke", sample }, { id: "numbers", label: "Brojevi", sample }] },
];
const preview = vi.fn();
const picked = vi.fn();
let root: Root;
let host: HTMLElement;
let room: number[] = [];
let textEnd = 220;

function Page({ touch }: { touch?: boolean }) {
  const [open, setOpen] = useState<RingOpen>(false);
  return (
    <>
      <textarea aria-label="List" />
      <ToolRing label="Alati za pisanje" items={ITEMS} open={open} onOpenChange={setOpen} onPreview={preview} onPick={picked} touch={touch}
        place={() => ({ x: 400, y: 230, textStart: 200, textEnd, left: 0, right: 1000, ceiling: 60 })} makeRoom={(px) => { room.push(px); }} />
    </>
  );
}

const get = <T extends Element>(selector: string) => host.querySelector<T>(selector)!;
const dot = () => get<HTMLButtonElement>("button");
const menu = () => host.querySelector("[role=menu]");
const pointer = (type: string, x: number, y: number, target: EventTarget = document.body, over: object = {}) =>
  act(() => { target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerType: "mouse", ...over })); });
const press = (key: string) => {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  act(() => { (document.activeElement ?? document.body).dispatchEvent(event); });
  return event;
};
const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(250); });
const previewed = () => preview.mock.calls.map(([item]) => (item as RingItem | null)?.id ?? null);

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(window, { innerWidth: 1000, innerHeight: 800 });
  preview.mockClear();
  picked.mockClear();
  room = [];
  textEnd = 220;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<Page />));
  // A synthetic pointerdown does not register a hardware pointer in jsdom.
  Object.defineProperty(dot(), "setPointerCapture", { configurable: true, value: vi.fn() });
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); });

// The centre of the ring opened below the text: 220 + 160 + 18; "Podebljano" is straight up from it.
const C = { x: 400, y: 398 };

describe("ToolRing (ED-KRUG-01)", () => {
  it("gives a finger a wider place to press than a mouse", () => {
    expect(dot().hasAttribute("data-touch")).toBe(false);
    act(() => root.render(<Page touch />));
    expect(dot().hasAttribute("data-touch")).toBe(true);
  });

  it("shows a dot with as many petals as there are tools and opens the ring without taking the focus", () => {
    expect(dot().dataset.on).toBe("true");
    expect(dot().style.left).toBe("400px");
    expect(dot().querySelectorAll("path")).toHaveLength(3);
    get<HTMLElement>("textarea").focus();
    pointer("pointerdown", 400, 230, dot().querySelector("circle")!);
    expect(dot().setPointerCapture).toHaveBeenCalledWith(0);
    expect(menu()?.getAttribute("aria-label")).toBe("Alati za pisanje");
    expect(dot().dataset.on).toBeUndefined();
    expect(document.activeElement).toBe(get("textarea"));
  });

  it("previews the tool under the mouse and takes it back in the middle, on Escape and on a click outside", () => {
    pointer("pointerdown", 400, 230, dot());
    pointer("pointerup", 400, 230);
    pointer("pointermove", C.x, C.y - 100);
    pointer("pointermove", C.x, C.y);
    pointer("pointermove", C.x, C.y - 100);
    press("Escape");
    expect(previewed()).toEqual(["bold", null, "bold", null]);
    expect(menu()).toBeNull();
    pointer("pointerdown", 400, 230, dot());
    pointer("pointerup", 400, 230);
    pointer("pointerdown", 900, 700);
    expect(menu()).toBeNull();
    expect(picked).not.toHaveBeenCalled();
  });

  it("chooses once with a click and does not take the preview back afterwards", async () => {
    pointer("pointerdown", 400, 230, dot());
    pointer("pointerup", 400, 230);
    for (const type of ["pointerdown", "pointerup", "pointerdown", "pointerup"]) pointer(type, C.x, C.y - 100);
    expect(picked.mock.calls).toEqual([[ITEMS[0]]]);
    await settle();
    expect(menu()).toBeNull();
    expect(previewed()).toEqual(["bold"]);
  });

  it("chooses by direction when dragged from the dot; a short pull only opens it", async () => {
    pointer("pointerdown", 400, 230, dot(), { pointerType: "touch" });
    pointer("pointermove", 405, 235, document.body, { pointerType: "touch", buttons: 1 });
    pointer("pointerup", 405, 235, document.body, { pointerType: "touch" });
    expect(menu()).not.toBeNull();
    expect(picked).not.toHaveBeenCalled();
    press("Escape");
    pointer("pointerdown", 400, 230, dot(), { pointerType: "touch" });
    pointer("pointermove", 450, 260, document.body, { pointerType: "touch", buttons: 1 });
    pointer("pointerup", 450, 260, document.body, { pointerType: "touch" });
    expect(picked.mock.calls).toEqual([[ITEMS[1]]]);
  });

  it("works with the keyboard alone, through the second ring and back", async () => {
    dot().focus();
    act(() => dot().click());
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Podebljano");
    press("ArrowLeft");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Popis");
    expect(document.activeElement?.getAttribute("aria-haspopup")).toBe("menu");
    press("Enter");
    await settle();
    expect(menu()?.getAttribute("aria-label")).toBe("Popis");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Točke");
    press("Escape");
    expect(menu()?.getAttribute("aria-label")).toBe("Alati za pisanje");
    press("Escape");
    await settle();
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(dot());
    expect(picked).not.toHaveBeenCalled();
  });

  it("chooses by number and leaves shortcuts and letters to the text", () => {
    pointer("pointerdown", 400, 230, dot());
    expect(press("a").defaultPrevented).toBe(false);
    expect(press("2").defaultPrevented).toBe(true);
    expect(picked.mock.calls).toEqual([[ITEMS[1]]]);
  });

  it("asks the page for room when the ring does not fit", () => {
    textEnd = 500;
    pointer("pointerdown", 400, 230, dot());
    expect(room).toEqual([50]);
  });

  it("names on and off tools and passes axe", async () => {
    pointer("pointerdown", 400, 230, dot());
    expect(get("[aria-label=Podebljano]").getAttribute("aria-checked")).toBe("true");
    expect(get("[aria-label=Kurziv]").getAttribute("role")).toBe("menuitemcheckbox");
    vi.useRealTimers();
    const found = await axe.run(host, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } });
    expect(found.violations.map((v) => v.id)).toEqual([]);
  });
});
