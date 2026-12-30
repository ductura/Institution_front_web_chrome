// @vitest-environment jsdom
// "Moji zadaci": the filter of this week (STE-ZAD-1), "Novo", "Sakrij gotove" and the own order (STE-ZAD-2).
import { act, createElement as h } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("../../shell/pins/PinButton", () => ({ PinButton: () => null }));
vi.mock("./details", async (original) => ({ ...await original<object>(), useDetails: () => ({ kind: "loading" }) }));
vi.mock("../read/paper", () => ({ paperReader: () => ({ text: async () => null, cover: async () => null }) }));
vi.mock("../courses/extension-request/RequestPanel", () => ({ default: () => null }));
vi.mock("./Guide", () => ({ Guide: () => null }));
import { installFakePlanServer } from "./plan-fake.test-support";
import { setPlanClient } from "./plan-store";
import { button, clean, key, mountDesk, press, rowOf, task, titles } from "./task-desk.test-support";

beforeEach(() => { window.localStorage.clear(); installFakePlanServer(); });
afterEach(() => { clean(); setPlanClient(null); });

// NOW is a Monday: 3 days is this week, 20 is not.
const ROWS = [task(1, "zadatak", -2, "Ogledni zakašnjeli"), task(2, "rad", 3, "Ogledni ovaj tjedan"), task(3, "zadatak", 20, "Ogledni kasniji"), task(4, "predano", -9, "Ogledni predani")];
const list = (host: HTMLElement) => host.querySelector<HTMLElement>('[aria-labelledby="mz-popis"]')!;
const arranged = (host: HTMLElement) => [...list(host).querySelectorAll("ol li strong")].map((node) => node.textContent);

describe("Samo ovaj tjedan (STE-ZAD-1)", () => {
  it("keeps the passed and this week's tasks, and is remembered", async () => {
    const first = await mountDesk(ROWS);
    await press(button(first.host, "Filtri"));
    await press(button(first.host, "Samo ovaj tjedan"));
    expect(titles(list(first.host))).toEqual(["Ogledni zakašnjeli", "Ogledni ovaj tjedan"]);
    clean();
    const { host } = await mountDesk(ROWS);
    await press(button(host, "Filtri"));
    expect(button(host, "Samo ovaj tjedan").getAttribute("aria-pressed")).toBe("true");
    await press(button(host, "Sve"));
    expect(titles(list(host))).toHaveLength(3);
  });
  it("says when nothing is due this week and leads back to all", async () => {
    const { host } = await mountDesk([ROWS[2]!]);
    await press(button(host, "Filtri"));
    await press(button(host, "Samo ovaj tjedan"));
    expect(list(host).textContent).toContain("Ovaj tjedan nema roka koji čeka.");
    await press(button(host, "Prikaži sve"));
    expect(titles(list(host))).toEqual(["Ogledni kasniji"]);
  });
  it("is not offered while the tasks are loading or could not be read", async () => {
    const { host } = await mountDesk([], { instead: h("p", { role: "alert" }, "Zadaci nisu učitani.") });
    expect(host.textContent).toContain("Zadaci nisu učitani.");
    expect(button(host, "Samo ovaj tjedan")).toBeUndefined();
    expect(button(host, "Poredaj")).toBeUndefined();
  });
});

describe("Novo, gotovi and the own order (STE-ZAD-2)", () => {
  it("marks a task this browser has not shown before, and nothing on the first visit", async () => {
    const first = await mountDesk(ROWS);
    expect(first.host.textContent).not.toContain("Novo");
    clean();
    const { host } = await mountDesk([...ROWS, task(5, "zadatak", 4, "Ogledni novi")]);
    expect(titles(list(host))).toContain("Ogledni noviNovo");
    expect(titles(list(host))).toContain("Ogledni ovaj tjedan");
  });
  it("puts the submitted works into one line, and brings them back", async () => {
    const { host } = await mountDesk(ROWS);
    await press(button(host, "Predano"));
    await press(button(host, "Sakrij gotove"));
    expect(titles(list(host))).toEqual([]);
    expect(list(host).textContent).toContain("1 gotov");
    await press(button(host, "Prikaži"));
    expect(titles(list(host))).toEqual(["Ogledni predani"]);
  });
  it("moves by the buttons and by the arrow keys, keeps the order and returns to the deadlines", async () => {
    const { host } = await mountDesk(ROWS);
    await press(button(host, "Način poretka, Poredaj"));
    await press(button(host, "Ručno posloži zadatke"));
    await press(button(host, "Pomakni gore: Ogledni kasniji"));
    expect(arranged(host)).toEqual(["Ogledni zakašnjeli", "Ogledni kasniji", "Ogledni ovaj tjedan"]);
    expect(host.textContent).toContain("Ogledni kasniji je sada na mjestu 2 od 3.");
    expect(await key(button(host, "Premjesti: Ogledni kasniji"), "ArrowUp")).toBe(true);
    await press(button(host, "Gotovo"));
    clean();
    const again = await mountDesk(ROWS);
    expect(titles(list(again.host))[0]).toBe("Ogledni kasniji");
    expect(list(again.host).querySelector("h3")!.textContent).toBe("Tvoj redoslijed");
    await press(button(again.host, "Način poretka, Poredaj"));
    await press(button(again.host, "Vrati po roku"));
    expect(titles(list(again.host))[0]).toBe("Ogledni zakašnjeli");
  });
  it("moves a task by dragging its handle over another row", async () => {
    const { host } = await mountDesk(ROWS);
    await press(button(host, "Način poretka, Poredaj"));
    await press(button(host, "Ručno posloži zadatke"));
    const rows = () => [...host.querySelectorAll<HTMLElement>("[data-arrange]")];
    const target = rows()[0]!;
    document.elementFromPoint = () => target;
    const at = (type: string) => new MouseEvent(type, { bubbles: true, button: 0 });
    await act(async () => { button(host, "Premjesti: Ogledni kasniji").dispatchEvent(at("pointerdown")); });
    await act(async () => { window.dispatchEvent(at("pointermove")); });
    await act(async () => { window.dispatchEvent(at("pointerup")); });
    expect(arranged(host)[0]).toBe("Ogledni kasniji");
  });
});

describe("the open task on a phone", () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it("shows the summary and the action between the rows, and the rest on a tap", async () => {
    vi.stubGlobal("matchMedia", (query: string) => Object.assign(new EventTarget(), { matches: query === "(max-width: 899.98px)" }));
    const { host } = await mountDesk(ROWS);
    const open = () => list(host).querySelector<HTMLElement>("#mz-zadatak")!;
    expect(open()).toBeNull();
    await press(rowOf(host, "Ogledni zakašnjeli"));
    expect(open().querySelector("a[aria-label]")).not.toBeNull();
    expect(open().textContent).not.toContain("Upute");
    await press(button(host, "Više o zadatku"));
    expect(button(host, "Manje o zadatku").getAttribute("aria-expanded")).toBe("true");
    expect(open().textContent).toContain("Upute");
  });
});
