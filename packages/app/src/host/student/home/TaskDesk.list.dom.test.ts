// @vitest-environment jsdom
// The list of "Moji zadaci": POKRET-M01 (each task once), M02 (quick changes end where the last choice says), M03 (the
// search), M06 (where a task opens), the keyboard, the drafts and the phone.
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), useSearchParams: () => new URLSearchParams() }));
vi.mock("../../shell/pins/PinButton", () => ({ PinButton: () => null }));
vi.mock("./details", async (original) => ({ ...await original<object>(), useDetails: () => ({ kind: "ready", instructions: "Probne upute.", min: null, max: null, ai: "prohibited", mentor: null }) }));
vi.mock("../read/paper", () => ({ paperReader: () => ({ text: async () => null, cover: async () => null }) }));
vi.mock("../courses/extension-request/RequestPanel", () => ({ default: () => null }));
vi.mock("./Guide", () => ({ Guide: () => null }));
import { installFakePlanServer, settlePlans } from "./plan-fake.test-support";
import { readOrder, writeOrder, TASKS_KEY_PREFIX } from "./desk-extras";
import { notePagePerson } from "../../../../../../src/client/page-person.ts";
import { setPlanClient } from "./plan-store";
import { button, clean, field, groupsOf, key, mountDesk, panelOf, press, rowOf, rowsOf, tabOn, tabsOf, task, titles, type, uuid } from "./task-desk.test-support";

beforeEach(() => { window.localStorage.clear(); push.mockReset(); });
afterEach(() => { clean(); vi.unstubAllGlobals(); });
const narrow = () => vi.stubGlobal("matchMedia", (query: string) => Object.assign(new EventTarget(), { matches: query === "(max-width: 899.98px)" }));
const chosen = (host: HTMLElement) => panelOf(host)?.querySelector("h2")?.textContent;

const NINETEEN = [
  task(1, "rad", 51, "Ogledni vodeći rad"),
  task(2, "zadatak", -2, "Ogledni zakašnjeli esej"),
  task(3, "zadatak", -5, "Ogledni zakašnjeli sažetak"),
  task(4, "zadatak", 5, "Ogledni esej za tjedan"),
  task(5, "zadatak", 11, "Ogledni esej za jedanaest dana"),
  ...Array.from({ length: 14 }, (_, i) => task(6 + i, "zadatak", 30 + i, `Ogledni kasniji zadatak ${i + 1}`)),
];

it("keeps the selection inline when a drawer shrinks the desk, then restores the split view", async () => {
  let resize: (width: number) => void = () => { throw new Error("Missing desk observer"); };
  vi.stubGlobal("ResizeObserver", class {
    constructor(private callback: (entries: { contentRect: { width: number } }[]) => void) {}
    observe(node: Element) {
      if (node.hasAttribute("data-task-layout")) resize = width => this.callback([{ contentRect: { width } }]);
    }
    unobserve() {}
    disconnect() {}
  });
  const { host } = await mountDesk([task(1, "rad", 1, "Prvi"), task(2, "rad", 2, "Drugi")]);
  await press(rowOf(host, "Drugi"));
  const item = rowOf(host, "Drugi").parentElement!;
  await act(async () => resize(586));
  expect(item.contains(panelOf(host))).toBe(true);
  await act(async () => resize(970));
  expect(item.contains(panelOf(host))).toBe(false);
  expect(chosen(host)).toBe("Drugi");
});

describe("each task once (M01)", () => {
  it("shows 19 rows, the passed ones first, then this week and the months", async () => {
    const { host } = await mountDesk(NINETEEN);
    expect(rowsOf(host)).toHaveLength(19);
    expect(new Set(rowsOf(host).map((li) => li.querySelector("button")!.id)).size).toBe(19);
    expect(groupsOf(host)).toEqual([["Rok prošao", 2], ["Ovaj tjedan", 1], ["Ožujak", 1], ["Travanj", 15]]);
    expect(titles(host).slice(0, 4)).toEqual(["Ogledni zakašnjeli sažetak", "Ogledni zakašnjeli esej", "Ogledni esej za tjedan", "Ogledni esej za jedanaest dana"]);
    expect(tabsOf(host)).toEqual(["Za predaju19", "Predano0", "Skice0"]);
  });
  it("keeps every row in place when the same set is read again, so nothing enters twice", async () => {
    const { host, again } = await mountDesk(NINETEEN);
    const before = rowsOf(host);
    await again(NINETEEN.map((row) => ({ ...row })));
    expect(rowsOf(host)).toHaveLength(before.length);
    rowsOf(host).forEach((li, i) => expect(li).toBe(before[i]));
  });
  it("says how much time a task has left, and its state in place of a guess", async () => {
    const { host } = await mountDesk([
      task(1, "zadatak", -2, "A"), task(2, "zadatak", 0.1, "B"), task(3, "obavijest", 1, "C"), task(4, "rad", 5, "D"),
      task(5, "zadatak", -1, "E", { unknown: true }), task(6, "rad", 30, "F", { dueAt: "", revision: { dueAt: null, createdAt: "2099-03-01T09:00:00Z" } }),
    ]);
    const end = (title: string) => rowOf(host, title).lastElementChild!;
    expect(end("A").textContent).toBe("Prije 2 dana");
    expect(end("A").getAttribute("data-late")).toBe("true");
    expect(end("B").hasAttribute("data-late")).toBe(false);
    expect(end("B").textContent).toBe("danas");
    expect(end("C").textContent).toBe("sutraPrvo obavijest");
    expect(end("D").textContent).toBe("za 5 dana");
    expect(end("E").textContent).toContain("Stanje nepoznato");
    expect(end("F").textContent).toBe("Na doradi");
    // The colour of a near deadline is not put on a task that may already be handed in.
    expect(end("C").className).toContain("soon");
    expect(end("D").className).not.toContain("soon");
    expect(end("E").className).not.toContain("soon");
  });
});

describe("the chosen task beside the list", () => {
  const ROWS = [task(1, "obavijest", 30, "Ogledna obavijest"), task(2, "rad", 12, "Ogledni kasniji rad"), task(3, "zadatak", 20, "Ogledni zadatak"), task(4, "predano", -3, "Ogledni predani rad")];
  it("opens on the suggested step, else on the nearest deadline, and waits while the step is not known", async () => {
    const { host, again } = await mountDesk(ROWS, { checking: true });
    expect(host.querySelector("[data-task-layout]")?.getAttribute("data-view")).toBe("Popis");
    expect(panelOf(host)).toBeNull();
    await again(ROWS, { step: { reason: "kasnije", row: ROWS[2]! } });
    expect(chosen(host)).toBe("Ogledni zadatak");
    expect(host.querySelector('[data-next-step="kasnije"]')).not.toBeNull();
    await again(ROWS, {});
    expect(chosen(host)).toBe("Ogledni kasniji rad");
  });
  it("is named by its row and changes with it", async () => {
    const { host } = await mountDesk(ROWS);
    await press(rowOf(host, "Ogledna obavijest"));
    expect(chosen(host)).toBe("Ogledna obavijest");
    expect(rowOf(host, "Ogledna obavijest").getAttribute("aria-expanded")).toBe("true");
    expect(document.getElementById(rowOf(host, "Ogledna obavijest").getAttribute("aria-controls")!)).toBe(panelOf(host));
    expect(host.querySelectorAll('[aria-expanded="true"]')).toHaveLength(1);
    // Back finds one element by the key of a task (return-state), and it holds the link that was opened.
    expect([...host.querySelectorAll(`[data-return-row="${uuid(1)}"]`)]).toEqual([panelOf(host)]);
  });
  it("leads to the notice, the receipt or the work, by a plain link (M06)", async () => {
    const { host } = await mountDesk(ROWS);
    const expected = { "Ogledna obavijest": ["Pročitaj obavijest", `zadatak/${uuid(1)}`], "Ogledni kasniji rad": ["Nastavi pisati", `radni-prostor/${uuid(2)}`],
      "Ogledni zadatak": ["Započni rad", `radni-prostor/${uuid(3)}`], "Ogledni predani rad": ["Otvori potvrdu", `radni-prostor/${uuid(4)}/predaja/potvrda`] };
    for (const [title, [action, path]] of Object.entries(expected)) {
      if (title === "Ogledni predani rad") await press(button(host, "Predano"));
      await press(rowOf(host, title));
      const link = panelOf(host)!.querySelector<HTMLAnchorElement>(`a[aria-label="${action}: ${title}"]`)!;
      expect(link.getAttribute("href")).toBe(`/aplikacija/student/${path}`);
      for (const init of [{ button: 1 }, { ctrlKey: true }, { metaKey: true }] as MouseEventInit[]) {
        const event = new MouseEvent(init.button === 1 ? "auxclick" : "click", { bubbles: true, cancelable: true, ...init });
        act(() => { link.dispatchEvent(event); });
        expect(event.defaultPrevented).toBe(false);
      }
    }
    expect(push).not.toHaveBeenCalled();
  });
  it("follows the arrow keys through the list and stops at its ends", async () => {
    const { host } = await mountDesk(ROWS);
    rowOf(host, "Ogledni kasniji rad").focus();
    expect(await key(document.activeElement!, "ArrowDown")).toBe(true);
    expect(chosen(host)).toBe("Ogledni zadatak");
    expect(document.activeElement).toBe(rowOf(host, "Ogledni zadatak"));
    await key(document.activeElement!, "ArrowUp");
    await key(document.activeElement!, "ArrowUp");
    expect(chosen(host)).toBe("Ogledni kasniji rad");
    expect(document.activeElement).toBe(rowOf(host, "Ogledni kasniji rad"));
  });
  it("opens the task of a sheet on the semester line, in its own view", async () => {
    const { host } = await mountDesk(ROWS);
    await type(field(host), "kasniji");
    await press(button(host, "Ogledni predani rad, predano"));
    expect(tabOn(host)).toMatch(/^Predano/);
    expect(field(host).value).toBe("");
    expect(chosen(host)).toBe("Ogledni predani rad");
    expect(document.activeElement).toBe(rowOf(host, "Ogledni predani rad"));
  });
});

describe("views and search", () => {
  const ROWS = [task(1, "zadatak", 20, "Čitanje izvora"), task(2, "zadatak", 3, "Ogledni esej"), task(3, "zadatak", -1, "Ogledni sažetak"), task(4, "predano", -9, "Predani prikaz")];
  const status = (host: HTMLElement) => host.querySelector('p[role="status"]')?.textContent;
  it("ends where the last of quick choices says, the same as a clean load (M02)", async () => {
    const { host } = await mountDesk(ROWS);
    for (const [name, gap] of [["Predano", 70], ["Skice", 95], ["Za predaju", 80], ["Predano", 75], ["Za predaju", 0]] as const) {
      await press(button(host, name));
      await act(async () => { await new Promise((resolve) => setTimeout(resolve, gap)); });
    }
    const { host: fresh } = await mountDesk(ROWS);
    expect(tabOn(host)).toBe("Za predaju3");
    expect([tabOn(host), groupsOf(host), titles(host), chosen(host)]).toEqual([tabOn(fresh), groupsOf(fresh), titles(fresh), chosen(fresh)]);
  });
  it("finds a title without its diacritics, counts only what it found and shows it (M03)", async () => {
    const { host } = await mountDesk(ROWS);
    await type(field(host), "citanje");
    expect(titles(host)).toEqual(["Čitanje izvora"]);
    expect(tabsOf(host)).toEqual(["Za predaju1", "Predano0", "Skice0"]);
    expect(chosen(host)).toBe("Čitanje izvora");
  });
  it("says when nothing matches; Escape and the cross empty the field and keep the focus in it", async () => {
    const { host } = await mountDesk(ROWS);
    field(host).focus();
    await type(field(host), "nepostojeći upit");
    expect(status(host)).toBe("Nijedan zadatak ne odgovara pretrazi.");
    expect(host.querySelector("section button[data-slot]")).toBeNull();
    expect(panelOf(host)).toBeNull();
    expect(await key(field(host), "Escape", { isComposing: true })).toBe(false);
    expect(field(host).value).toBe("nepostojeći upit");
    expect(await key(field(host), "Escape")).toBe(true);
    expect(field(host).value).toBe("");
    expect(titles(host)).toHaveLength(3);
    expect(host.querySelector("section button[data-slot]")).not.toBeNull();
    expect(await key(field(host), "Escape")).toBe(false);
    await type(field(host), "esej");
    await press(button(host, "Očisti pretragu"));
    expect(field(host).value).toBe("");
    expect(document.activeElement).toBe(field(host));
  });
  it("clears an empty search without resetting the saved task order", async () => {
    const order = [uuid(1), uuid(3), uuid(2)];
    writeOrder(order);
    const { host } = await mountDesk(ROWS);
    const before = titles(host);
    await type(field(host), "nepostojeći upit");
    await press(button(host, "Očisti filtre i pretragu"));
    expect(field(host).value).toBe("");
    expect(titles(host)).toEqual(before);
    expect(readOrder()).toEqual(order);
  });
  it("offers a match that is in another view and keeps the query there", async () => {
    const { host } = await mountDesk(ROWS);
    await type(field(host), "prikaz");
    expect(status(host)).toBe("Rezultati su u drugom prikazu: Predano.");
    await press(button(host, "Prikaži rezultate (1)"));
    expect(tabOn(host)).toBe("Predano1");
    expect(field(host).value).toBe("prikaz");
    expect(titles(host)).toEqual(["Predani prikaz"]);
  });
  it("says that all is handed in only when that is known", async () => {
    const sent = [task(4, "predano", -9, "Predani prikaz")];
    const { host, again } = await mountDesk(sent, { checking: true });
    expect(status(host)).toBe("Ovdje još nema ničega.");
    await again(sent, {});
    expect(status(host)).toBe("Sve je predano.");
  });
  it("reads the states again from the notice above the list", async () => {
    const retry = vi.fn();
    const { host } = await mountDesk([task(1, "zadatak", 3, "A", { unknown: true })], { onRetryStates: retry });
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("Stanje radova trenutno nije učitano");
    await press(button(host, "Pokušaj ponovno"));
    expect(retry).toHaveBeenCalledOnce();
  });
});

describe("drafts beside the tasks", () => {
  const skice = { items: [{ id: "s1", title: "", updatedAt: 1_700_000_000_000, rev: 0, words: 1240, blocks: [{ kind: "p" as const, text: "Početak skice" }] }], problem: null, remove: vi.fn(async () => true) };
  it("have their own view, also when the tasks could not be read", async () => {
    const { host } = await mountDesk([], { skice, instead: "Zadaci nisu dostupni." });
    expect(host.textContent).toContain("Zadaci nisu dostupni.");
    await press(button(host, "Skice"));
    expect(host.textContent).not.toContain("Zadaci nisu dostupni.");
    expect(groupsOf(host)).toEqual([["Vidite ih samo Vi", 1]]);
    expect(rowsOf(host)[0]!.textContent).toContain("1.240 riječi");
    expect(panelOf(host)!.querySelector("a[href='/aplikacija/student/skica/s1']")).not.toBeNull();
    expect(panelOf(host)!.textContent).toContain("Početak skice");
  });
  it("are deleted only after a confirmation", async () => {
    HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
    HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
    const { host } = await mountDesk([], { skice });
    await press(button(host, "Skice"));
    const remove = [...panelOf(host)!.querySelectorAll("button")].find((b) => b.getAttribute("aria-label")?.toLowerCase().includes("skic"))!;
    await press(remove);
    const dialog = document.querySelector("dialog[open]")!;
    await press(dialog.querySelectorAll("button")[dialog.querySelectorAll("button").length - 2]!);
    expect(skice.remove).not.toHaveBeenCalled();
    await press(remove);
    const buttons = document.querySelector("dialog[open]")!.querySelectorAll("button");
    await press(buttons[buttons.length - 1]!);
    expect(skice.remove).toHaveBeenCalledExactlyOnceWith("s1");
  });
});

describe("on a phone", () => {
  it("opens the task under its row, closes it with the same row and moves the focus without opening", async () => {
    narrow();
    const { host } = await mountDesk([task(1, "zadatak", 3, "Prvi"), task(2, "zadatak", 9, "Drugi")]);
    expect(panelOf(host)).toBeNull();
    await press(rowOf(host, "Prvi"));
    expect(rowOf(host, "Prvi").parentElement!.contains(panelOf(host))).toBe(true);
    await press(rowOf(host, "Drugi"));
    expect(host.querySelectorAll("#mz-zadatak")).toHaveLength(1);
    expect(rowOf(host, "Drugi").parentElement!.contains(panelOf(host))).toBe(true);
    await press(rowOf(host, "Drugi"));
    expect(panelOf(host)).toBeNull();
    await key(rowOf(host, "Drugi"), "ArrowUp");
    expect(document.activeElement).toBe(rowOf(host, "Prvi"));
    expect(panelOf(host)).toBeNull();
  });
});

describe("the step planned for today", () => {
  it("stands in the row of its task, and only while it is open", async () => {
    const server = installFakePlanServer();
    try {
      const at = (id: string, day: string, done = false) => ({ id, text: `Probni korak ${id}`, done, day });
      server.seed(uuid(1), [at("a", "2099-03-01"), at("b", "2099-03-02"), at("c", "2099-03-03")]);
      server.seed(uuid(2), [at("d", "2099-03-02", true)]);
      const { host } = await mountDesk([task(1, "zadatak", 5, "Ogledni esej"), task(2, "zadatak", 6, "Ogledni sažetak")]);
      await act(settlePlans);
      expect(rowOf(host, "Ogledni esej")?.textContent).toContain("Danas: Probni korak b");
      expect(rowOf(host, "Ogledni sažetak")?.textContent).not.toContain("Danas:");
    } finally { setPlanClient(null); }
  });
});

it("previews a sort without committing it and opens the calendar for the same tasks", async () => {
  const { host } = await mountDesk([task(1, "zadatak", 1, "Zora"), task(2, "zadatak", 2, "Ana")]);
  await press(button(host, "Način poretka"));
  const sort = button(host, "Po nazivu");
  const point = async (event: string) => {
    const input = Object.assign(new MouseEvent(event, { bubbles: true }), { pointerType: "mouse" });
    Object.defineProperty(input, "movementX", { value: event === "pointermove" ? 1 : 0 });
    await act(async () => { sort.dispatchEvent(input); });
  };
  await point("pointerover");
  expect(titles(host)).toEqual(["Zora", "Ana"]);
  await point("pointermove");
  expect(titles(host)).toEqual(["Ana", "Zora"]);
  await point("pointerout");
  expect(titles(host)).toEqual(["Zora", "Ana"]);
  await press(sort);
  await press(button(host, "Gotovo"));
  expect(titles(host)).toEqual(["Ana", "Zora"]);
  await press(button(host, "Prikaz"));
  await press(button(host, "Kalendar"));
  expect(host.querySelector('[aria-label="Kalendar rokova"]')).not.toBeNull();
});

it("keeps unknown work out of overdue results and restores folded rows", async () => {
  const { host } = await mountDesk([
    task(1, "zadatak", -3, "Otvoren"),
    task(2, "zadatak", -4, "Nepoznat", { unknown: true }),
    task(3, "zadatak", 12, "Budući"),
  ]);
  await press(button(host, "Sažmi sve"));
  expect(rowsOf(host).every(li => li.closest("ul")?.hidden)).toBe(true);
  await press(button(host, "Proširi sve"));
  expect(rowsOf(host).every(li => !li.closest("ul")?.hidden)).toBe(true);
  await press(button(host, "Filtri"));
  await press(button(host, "Rok je prošao"));
  expect(titles(host)).toEqual(["Otvoren"]);
});

it("keeps the active grid and task filter when a query starts and when it is cleared", async () => {
  const { host } = await mountDesk([task(1, "zadatak", 1, "Plan A"), task(2, "rad", 2, "Plan B")]);
  await press(button(host, "Filtri"));
  await press(button(host, "Započeto"));
  await press(button(host, "Gotovo"));
  await press(button(host, "Prikaz"));
  await press(button(host, "Mreža"));
  await press(button(host, "Gotovo"));
  await type(field(host), "Plan");
  expect(host.querySelector("[data-task-layout]")?.getAttribute("data-view")).toBe("Mreža");
  expect(rowsOf(host)).toHaveLength(1);
  expect(rowsOf(host)[0]?.textContent).toContain("Plan B");
  await press(button(host, "Očisti filtre i pretragu"));
  expect(rowsOf(host)).toHaveLength(2);
  expect(host.querySelector("[data-task-layout]")?.getAttribute("data-view")).toBe("Mreža");
});

it("shows private dates only for their owner and shares pending steps with both calendars", async () => {
  narrow();
  const who = "a".repeat(64);
  const server = installFakePlanServer();
  const row = task(1, "rad", 3, "Izvori");
  server.seed(row.id, [
    { id: "korak2", text: "Provjeriti navode", done: false, day: "2099-03-04" },
    { id: "korak3", text: "Završeno", done: true, day: "2099-03-04" },
  ]);
  notePagePerson(who);
  localStorage.setItem(TASKS_KEY_PREFIX + "personal:" + who + ":" + row.id, JSON.stringify({
    deadline: "2099-03-02T09:00", remind: "2099-03-03T11:00", note: "Privatni sadržaj",
  }));
  try {
    const { host } = await mountDesk([row]);
    await act(settlePlans);
    const dates = () => [...host.querySelectorAll("button[aria-label]")].map(b => b.getAttribute("aria-label")).join(" ");
    for (const mode of ["Tjedan", "Mjesec", "Kalendar"]) {
      if (mode === "Mjesec") await press(button(host, "Mjesec"));
      if (mode === "Kalendar") {
        await press(button(host, "Prikaz"));
        await press(button(host, "Kalendar"));
      }
      expect(dates()).toContain("Moj rok, Izvori");
      expect(dates()).toContain("Podsjetnik, Izvori");
      expect(dates()).toContain("Planirani korak, Provjeriti navode");
      expect(dates()).not.toContain("Planirani korak, Završeno");
      expect(dates()).not.toContain("Privatni sadržaj");
    }
    await act(async () => notePagePerson("b".repeat(64)));
    expect(dates()).not.toContain("Moj rok, Izvori");
    expect(dates()).not.toContain("Podsjetnik, Izvori");
  } finally { clean(); setPlanClient(null); notePagePerson(null); }
});

it("offers only local planning on an unread notice and keeps the notice as the first action", async () => {
  narrow();
  const server = installFakePlanServer();
  notePagePerson("a".repeat(64));
  try {
    const { host } = await mountDesk([task(9, "obavijest", 2, "Obvezna obavijest")]);
    await press(button(host, "Prikaz"));
    await press(button(host, "Mreža"));
    await press(button(host, "Gotovo"));
    const row = rowsOf(host)[0]!;
    expect(button(row, "Moj plan")).toBeTruthy();
    await press(row.querySelector("button[aria-expanded]")!);
    expect(row.querySelector('a[aria-label^="Pročitaj obavijest"]')).not.toBeNull();
    expect(row.querySelector('a[aria-label^="Započni rad"]')).toBeNull();
    expect(row.querySelectorAll('button[aria-haspopup="dialog"]')).not.toHaveLength(0);
    expect(server.calls.filter(call => call.id.startsWith("student.assignment-plan."))).toHaveLength(0);
  } finally { clean(); setPlanClient(null); notePagePerson(null); }
});

it("keeps the day distinct from the count when two deadlines share a date", async () => {
  narrow();
  const { host } = await mountDesk([task(1, "zadatak", 1, "Izvori"), task(2, "zadatak", 1, "Sažetak")]);
  for (const mode of ["Tjedan", "Kalendar"]) {
    if (mode === "Kalendar") {
      await press(button(host, "Prikaz"));
      await press(button(host, "Kalendar"));
    }
    const day = host.querySelector('button > b > sup[data-count="2"], button > sup[data-count="2"]')?.closest("button");
    expect(day?.textContent?.trim()).toMatch(/^(Ut )?3$/);
    expect(day?.getAttribute("aria-label")).toContain("Izvori");
    expect(day?.getAttribute("aria-label")).toContain("Sažetak");
  }
});

it("filters the desk by date and restores the list when the same date is pressed again", async () => {
  narrow();
  const { host } = await mountDesk([
    task(1, "zadatak", 1, "Izvori"), task(2, "zadatak", 1, "Sažetak"), task(3, "zadatak", 3, "Esej"),
  ]);
  const day = () => host.querySelector<HTMLButtonElement>('[data-day="2099-03-03"]')!;
  for (const date of host.querySelectorAll<HTMLButtonElement>("button[data-day]")) {
    expect(date.getAttribute("aria-label")).toContain(date.textContent!.trim());
  }
  await press(day());
  expect(day().getAttribute("aria-pressed")).toBe("true");
  expect(titles(host)).toEqual(["Izvori", "Sažetak"]);
  await press(day());
  expect(titles(host)).toHaveLength(3);
  await press(host.querySelector<HTMLButtonElement>('[data-day="2099-03-04"]')!);
  expect(titles(host)).toHaveLength(0);
  await press(button(host, "Danas"));
  expect(titles(host)).toHaveLength(3);
});

it("navigates the calendar across months with a single tab stop without filtering on focus", async () => {
  narrow();
  const { host } = await mountDesk([task(1, "zadatak", 2, "Izvori")]);
  await press(button(host, "Mjesec"));
  const day = host.querySelector<HTMLButtonElement>('[data-day="2099-03-31"]')!;
  await key(day, "PageDown");
  expect(document.activeElement?.getAttribute("data-day")).toBe("2099-04-30");
  expect(host.querySelectorAll('[data-day][tabindex="0"]')).toHaveLength(1);
  await key(document.activeElement!, "ArrowRight");
  expect(document.activeElement?.getAttribute("data-day")).toBe("2099-05-01");
  expect(titles(host)).toEqual(["Izvori"]);
});

it("sorts table columns in both directions and resizes the split view from the keyboard", async () => {
  const { host } = await mountDesk([task(1, "zadatak", 1, "Zora"), task(2, "rad", 2, "Ana")]);
  await press(button(host, "Prikaz"));
  await press(button(host, "Tablica"));
  await press(button(host, "Gotovo"));
  const heading = host.querySelector<HTMLButtonElement>('[aria-label="Poredaj, Zadatak"]')!;
  await press(heading);
  expect(titles(host)).toEqual(["Ana", "Zora"]);
  await press(heading);
  expect(titles(host)).toEqual(["Zora", "Ana"]);
  await press(button(host, "Prikaz"));
  await press(button(host, "Podijeljeno"));
  await press(button(host, "Gotovo"));
  const handle = host.querySelector<HTMLElement>('[role="separator"]')!;
  await key(handle, "ArrowRight");
  expect(handle.getAttribute("aria-valuenow")).toBe("48");
  await key(handle, "Home");
  expect(handle.getAttribute("aria-valuenow")).toBe("30");
});

it("starts the grid with all cards visible after selecting a task in the desktop list", async () => {
  const { host } = await mountDesk([task(1, "zadatak", 1, "Izvori"), task(2, "rad", 2, "Esej")]);
  await press(rowOf(host, "Esej"));
  expect(chosen(host)).toBe("Esej");
  await press(button(host, "Prikaz"));
  await press(button(host, "Mreža"));
  await press(button(host, "Gotovo"));
  expect(panelOf(host)).toBeNull();
  expect(rowsOf(host)).toHaveLength(2);
});

it("keeps submission filters separate and recovers from no matches without hiding the receipt", async () => {
  const { host } = await mountDesk([
    task(1, "rad", 1, "Rad u tijeku"),
    task(2, "predano", -3, "Zora", { feedback: "none" }),
    task(3, "predano", -4, "Ana", { feedback: "none" }),
  ]);
  await press(button(host, "Predano"));
  await press(button(host, "Način poretka, Poredaj"));
  expect(button(host, "Semestar predaje")).toBeTruthy();
  await press(button(host, "Po nazivu"));
  await press(button(host, "Gotovo"));
  expect(titles(host)).toEqual(["Ana", "Zora"]);
  await press(button(host, "Filtri"));
  await press(button(host, "Novi komentari"));
  await press(button(host, "Gotovo"));
  expect(titles(host)).toHaveLength(0);
  expect(host.textContent).toContain("Nema zadataka za odabrane filtre.");
  await press(button(host, "Za predaju"));
  expect(titles(host)).toEqual(["Rad u tijeku"]);
  await press(button(host, "Predano"));
  await press(button(host, "Prikaži sve"));
  expect(titles(host)).toEqual(["Ana", "Zora"]);
  expect(panelOf(host)?.querySelector("a[href$='/predaja/potvrda']")).not.toBeNull();
});

it("sorts drafts independently, keeps their editor links and never offers assignment filters", async () => {
  const skice = { items: [
    { id: "s1", title: "Zima", updatedAt: 1_700_000_001_000, words: 75, blocks: [] },
    { id: "s2", title: "Jesen", updatedAt: 1_700_000_000_000, words: 300, blocks: [] },
  ], problem: null, remove: vi.fn(async () => true) };
  const { host } = await mountDesk([task(1, "rad", 1, "Esej")], { skice });
  await press(button(host, "Skice"));
  expect(button(host, "Filtri")).toBeUndefined();
  await press(button(host, "Način poretka, Poredaj"));
  await press(button(host, "Broj riječi"));
  await press(button(host, "Gotovo"));
  expect(titles(host)).toEqual(["Jesen", "Zima"]);
  await press(button(host, "Prikaz"));
  expect(button(host, "Kalendar")).toBeUndefined();
  await press(button(host, "Tablica"));
  await press(button(host, "Gotovo"));
  expect(button(host, "Poredaj, Skica")).toBeTruthy();
  await press(rowOf(host, "Jesen"));
  expect(panelOf(host)?.querySelector("a[href$='/student/skica/s2']")).not.toBeNull();
  await press(button(host, "Za predaju"));
  expect(titles(host)).toEqual(["Esej"]);
  await press(button(host, "Skice"));
  expect(titles(host)).toEqual(["Jesen", "Zima"]);
  expect(skice.remove).not.toHaveBeenCalled();
});

it("keeps the task table aligned when columns are reordered or hidden", async () => {
  const { host } = await mountDesk([task(1, "rad", 1, "Izvori", { words: 125 })]);
  await press(button(host, "Prikaz"));
  await press(button(host, "Tablica"));
  await press(button(host, "Pomakni gore, Status"));
  const headers = () => [...host.querySelectorAll('[aria-label="Poredaj po stupcu"] button')].map(item => item.textContent);
  const cells = () => [...rowOf(host, "Izvori").querySelectorAll("[data-column]")].map(item => item.getAttribute("title"));
  expect(headers().indexOf("Status")).toBeLessThan(headers().indexOf("Rok"));
  expect(cells()).toEqual(headers().slice(1));
  await press([...host.querySelectorAll("button")].find(node => node.textContent === "Status" && !node.closest("[hidden]") && !node.hasAttribute("aria-label"))!);
  await press(button(host, "Gotovo"));
  expect(headers()).not.toContain("Status");
  expect(cells()).toEqual(headers().slice(1));
});

it("applies the quick appearance and paper options, then restores automatic placement", async () => {
  const { host } = await mountDesk([task(1, "predano", -3, "Izvori"), task(2, "rad", 1, "Esej")]);
  await press(button(host, "Predano"));
  await press(button(host, "Prikaz"));
  const set = async (label: string, value: string) => {
    const input = [...host.querySelectorAll("select")].find(node => node.closest("label")?.textContent?.startsWith(label))!;
    await act(async () => { input.value = value; input.dispatchEvent(new Event("change", { bubbles: true })); });
  };
  const desk = () => host.querySelector<HTMLElement>("[data-task-layout]")!;
  await set("Gumb Izgled", "left");
  await set("Pregled dokumenta", "small");
  await press(button(host, "Gotovo"));
  expect(desk().dataset.quickPosition).toBe("left");
  expect(desk().dataset.paperSize).toBe("small");
  await press(button(host, "Za predaju"));
  expect(desk().dataset.quickPosition).toBe("left");
  await press(button(host, "Prikaz"));
  await set("Gumb Izgled", "");
  await set("Pregled dokumenta", "");
  await press(button(host, "Gotovo"));
  expect(desk().dataset.quickPosition).toBeUndefined();
  expect(desk().dataset.paperSize).toBeUndefined();
});
