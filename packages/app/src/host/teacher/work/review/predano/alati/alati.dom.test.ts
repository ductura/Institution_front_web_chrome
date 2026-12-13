// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_LOOK, Downloads, MastActions, MoreTools, PocketBar, ReaderSearch, ReaderToolRow, ReadingSettings,
  changeLook, findAll, normalizeLook, readLook, readingScope, useFocusMode, writeLook,
  type LookStorage, type SearchBlock,
} from "./index";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

const render = (el: Parameters<Root["render"]>[0]) => act(() => root.render(el));
const click = (el: Element | null) => { if (el === null) throw new Error("missing"); act(() => { (el as HTMLElement).click(); }); };
const byLabel = (label: string) => document.querySelector(`[aria-label="${label}"]`);
const memory = (): LookStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v); } };
};

const blocks: SearchBlock[] = [
  { id: "a", title: "Uvod", text: "Rad opisuje plan. Plan je jasan." },
  { id: "b", title: "Literatura", text: "Plan rada, Zagreb 2020." },
];

describe("search model", () => {
  it("finds every place in the order of the work, ignoring case", () => {
    const hits = findAll(blocks, "  PLAN ");
    expect(hits.map((x) => [x.block, x.start])).toEqual([["a", 12], ["a", 18], ["b", 0]]);
    expect(hits[2]?.title).toBe("Literatura");
  });
  it("stops at 150 and ignores an empty query", () => {
    const many: SearchBlock[] = [{ id: "x", title: "T", text: "aa ".repeat(400) }];
    expect(findAll(many, "aa")).toHaveLength(150);
    expect(findAll(blocks, "   ")).toEqual([]);
  });
});

describe("look model", () => {
  it("keeps the size between 80 and 150 and resets to the default", () => {
    let look = DEFAULT_LOOK;
    for (let i = 0; i < 9; i++) look = changeLook(look, { step: 10 });
    expect(look.size).toBe(150);
    for (let i = 0; i < 9; i++) look = changeLook(look, { step: -10 });
    expect(look.size).toBe(80);
    expect(changeLook(look, { reset: true })).toEqual(DEFAULT_LOOK);
  });
  it("reads only known values back from the browser", () => {
    const s = memory();
    expect(writeLook({ ...DEFAULT_LOOK, theme: "light", size: 120 }, s)).toBe(true);
    expect(readLook(s)).toMatchObject({ theme: "light", size: 120 });
    s.setItem("ductura.predano.citanje.v1", "{\"theme\":\"x\",\"size\":9999}");
    expect(readLook(s)).toMatchObject({ theme: "dark", size: 150 });
    s.setItem("ductura.predano.citanje.v1", "not json");
    expect(readLook(s)).toEqual(DEFAULT_LOOK);
    expect(normalizeLook(null)).toEqual(DEFAULT_LOOK);
    expect(readingScope({ ...DEFAULT_LOOK, size: 110 }).style).toEqual({ "--reading-size": "1.1" });
  });
});

describe("ReaderSearch", () => {
  it("lists hits with the chapter and opens the first on Enter", () => {
    const onPick = vi.fn(); const onClose = vi.fn();
    render(h(ReaderSearch, { blocks, onPick, onClose }));
    const input = document.querySelector<HTMLInputElement>("input[type=search]")!;
    expect(input.placeholder).toBe("Riječ ili dio rečenice");
    act(() => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      set.call(input, "plan");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(document.querySelector("[role=status]")?.textContent).toBe("Rezultati: 3");
    expect(document.querySelector("mark")?.parentElement?.textContent?.startsWith("…")).toBe(true);
    expect(document.querySelectorAll("mark")).toHaveLength(3);
    expect(document.body.textContent).toContain("Literatura");
    act(() => { input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ block: "a", start: 12 }));
    expect(onClose).toHaveBeenCalled();
  });
  it("says so when nothing is found", () => {
    render(h(ReaderSearch, { blocks, onPick: vi.fn(), onClose: vi.fn() }));
    const input = document.querySelector<HTMLInputElement>("input[type=search]")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "zzz");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(document.querySelector("[role=status]")?.textContent).toBe("Nema rezultata za ovaj upit.");
  });
});

describe("ReadingSettings", () => {
  it("changes interface, sheet, typeface and size, and resets", () => {
    const onChange = vi.fn();
    render(h(ReadingSettings, { look: DEFAULT_LOOK, onChange, onClose: vi.fn() }));
    expect(document.body.textContent).toContain("100 %");
    click(byLabel("Povećaj tekst"));
    expect(onChange).toHaveBeenLastCalledWith({ step: 10 });
    click(byLabel("Smanji tekst"));
    expect(onChange).toHaveBeenLastCalledWith({ step: -10 });
    click([...document.querySelectorAll("button")].find((b) => b.textContent === "Svijetlo") ?? null);
    expect(onChange).toHaveBeenLastCalledWith({ set: "theme", value: "light" });
    click([...document.querySelectorAll("button")].find((b) => b.textContent === "Instrument") ?? null);
    expect(onChange).toHaveBeenLastCalledWith({ set: "sans", value: true });
    click([...document.querySelectorAll("button")].find((b) => b.textContent === "Zadani prikaz") ?? null);
    expect(onChange).toHaveBeenLastCalledWith({ reset: true });
  });
  it("shows the size in per cent and marks the chosen values", () => {
    render(h(ReadingSettings, { look: { ...DEFAULT_LOOK, size: 150, paper: "dark" }, onChange: vi.fn(), onClose: vi.fn() }));
    expect(document.querySelector("b")?.textContent).toBe("150 %");
    const pressed = [...document.querySelectorAll("[aria-pressed=true]")].map((b) => b.textContent);
    expect(pressed).toEqual(["Grafitno", "Tamni", "Newsreader"]);
  });
});

describe("tool row and focus mode", () => {
  const Probe = ({ reading }: { reading: boolean }) => {
    const f = useFocusMode();
    return h("div", { "data-focus": String(f.focus) },
      h(ReaderToolRow, { reading, focus: f.focus, onSearch: vi.fn(), onSettings: vi.fn(), onToggleFocus: f.toggle, bookmarkSlot: h("i", { id: "bm" }) }));
  };
  it("toggles focus with the button, F and Esc", () => {
    render(h(Probe, { reading: true }));
    const state = () => host.firstElementChild!.getAttribute("data-focus");
    expect(byLabel("Čitanje bez ometanja")).not.toBeNull();
    click(byLabel("Čitanje bez ometanja"));
    expect(state()).toBe("true");
    expect(byLabel("Izađi iz fokusa")).not.toBeNull();
    act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    expect(state()).toBe("false");
    act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "f", bubbles: true })); });
    expect(state()).toBe("true");
  });
  it("shows search and bookmark only in the reading view", () => {
    render(h(Probe, { reading: true }));
    expect(byLabel("Pronađi u radu")).not.toBeNull();
    expect(document.getElementById("bm")).not.toBeNull();
    render(h(Probe, { reading: false }));
    expect(byLabel("Pronađi u radu")).toBeNull();
    expect(document.getElementById("bm")).toBeNull();
    expect(byLabel("Postavke čitanja")).not.toBeNull();
  });
  it("ignores F while typing", () => {
    render(h("div", null, h("input", { id: "i" }), h(Probe, { reading: true })));
    const input = document.getElementById("i")!;
    act(() => { input.dispatchEvent(new KeyboardEvent("keydown", { key: "f", bubbles: true })); });
    expect(host.querySelector("[data-focus]")!.getAttribute("data-focus")).toBe("false");
  });
});

describe("Downloads", () => {
  it("shows only what the caller can supply and runs it", async () => {
    const work = vi.fn(async () => {}); const print = vi.fn(); const onClose = vi.fn();
    render(h(Downloads, { version: 2, handlers: { work, print }, onClose }));
    const labels = [...document.querySelectorAll("b")].map((s) => s.textContent);
    expect(labels).toEqual(["Predani rad", "Ispiši rad ili spremi kao PDF"]);
    await act(async () => { click([...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Predani rad")) ?? null); });
    expect(work).toHaveBeenCalledTimes(1);
    await act(async () => { click([...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Ispiši")) ?? null); });
    expect(print).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalled();
  });
  it("reports a failed file", async () => {
    render(h(Downloads, { version: 2, handlers: { work: async () => { throw new Error("x"); } }, onClose: vi.fn() }));
    await act(async () => { click([...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Predani rad")) ?? null); });
    expect(document.querySelector("[role=alert]")?.textContent).toBe("Datoteka nije pripremljena. Pokušaj ponovno.");
  });
});

describe("PocketBar and MoreTools", () => {
  it("opens the four panels", () => {
    const onOpen = vi.fn();
    render(h(PocketBar, { onOpen }));
    const items = [...document.querySelectorAll("nav button")];
    expect(items.map((b) => b.textContent)).toEqual(["Sadržaj", "Komentari", "Bilješke", "Predaja"]);
    click(items[1] ?? null);
    expect(onOpen).toHaveBeenCalledWith("comments");
  });
  it("lists the views, closes and chooses, and hides missing links", () => {
    const onChoose = vi.fn(); const onClose = vi.fn();
    render(h(MoreTools, { version: 3, onChoose, onClose, links: { mentor: "/m", replay: null, defence: null, studio: "/s" } }));
    expect(document.body.textContent).toContain("Zaključana verzija V3");
    expect(document.body.textContent).not.toContain("ostaju u ovom pregledniku");
    expect([...document.querySelectorAll("a b")].map((a) => a.textContent)).toEqual(["Mentorski prikaz", "Studio"]);
    click([...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Usporedba")) ?? null);
    expect(onClose).toHaveBeenCalled();
    expect(onChoose).toHaveBeenCalledWith("compare");
  });
  it("mast buttons call back", () => {
    const onDownloads = vi.fn(); const onMore = vi.fn();
    render(h(MastActions, { onDownloads, onMore }));
    click(byLabel("Preuzmi ili ispiši")); click(byLabel("Više mogućnosti"));
    expect(onDownloads).toHaveBeenCalled(); expect(onMore).toHaveBeenCalled();
  });
});

describe("dialog", () => {
  it("closes on cancel (Esc) and on the close button", () => {
    const onClose = vi.fn();
    render(h(ReadingSettings, { look: DEFAULT_LOOK, onChange: vi.fn(), onClose }));
    act(() => { document.querySelector("dialog")!.dispatchEvent(new Event("cancel", { cancelable: true })); });
    expect(onClose).toHaveBeenCalledTimes(1);
    click(byLabel("Zatvori"));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
