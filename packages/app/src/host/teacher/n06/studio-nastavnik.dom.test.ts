// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { afterEach, expect, it } from "vitest";

// The real live-host.js, core.js and the generated teacher Studio home run together in one document,
// fed through the same MessageChannel the app uses. Nothing here is a copy of their logic.
const dir = join(import.meta.dirname, "../../../../public/studio60");
const alias = (id: string) => "p" + Array.from(id, (char) => char.codePointAt(0)!.toString(16)).join("_");
const hostile = `<img src=x onerror=alert(1)> "quoted" 'single' &amp;`;

type Env = { D30: any; [key: string]: any };
const ports: MessagePort[] = [];
const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const port of ports.splice(0)) port.close();
  for (const cleanup of cleanups.splice(0)) cleanup();
  document.body.replaceChildren();
});

// jsdom has no modal dialog; the production code calls showModal() and close() directly.
const dialogPrototype = HTMLDialogElement.prototype;
if (typeof dialogPrototype.showModal !== "function") dialogPrototype.showModal = function showModal() { this.setAttribute("open", ""); };
if (typeof dialogPrototype.close !== "function") {
  dialogPrototype.close = function close() {
    if (!this.hasAttribute("open")) return;
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
}

async function open(input: Record<string, unknown>, { header = true } = {}) {
  document.body.innerHTML = '<div id="app"><div id="head"></div><div id="paper"></div></div>';
  const posted: { message: any; ports: readonly MessagePort[] }[] = [];
  const listeners: Record<string, ((event?: unknown) => void)[]> = {};
  const errors: unknown[] = [];
  const onError = (event: ErrorEvent) => errors.push(event.error ?? event.message);
  window.addEventListener("error", onError);
  cleanups.push(() => window.removeEventListener("error", onError));
  const env = vm.createContext({
    document, HTMLElement, MutationObserver, NodeFilter, MessageChannel, URL, Event, queueMicrotask, setTimeout, clearTimeout,
    localStorage: window.localStorage, ResizeObserver: undefined,
    console: { ...console, error: (...args: unknown[]) => errors.push(args), warn: (...args: unknown[]) => errors.push(args) },
  }) as Env;
  env.window = env;
  env.self = env;
  env.parent = { postMessage: (message: unknown, _origin: string, transfer: MessagePort[]) => posted.push({ message, ports: transfer ?? [] }) };
  env.addEventListener = (type: string, fn: () => void) => { (listeners[type] ??= []).push(fn); };
  env.removeEventListener = () => {};
  env.dispatchEvent = () => true;
  env.getSelection = () => null;
  env.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  env.innerWidth = 1200;
  for (const file of ["studio/icons.js", "studio/core.js", "studio-nastavnik.js", "studio/live-host.js"]) {
    vm.runInContext(readFileSync(join(dir, file), "utf8"), env);
  }
  if (header) for (const fn of listeners.DOMContentLoaded ?? []) fn();
  const ready = posted.find((entry) => entry.message?.type === "studio-ready");
  const port = ready?.ports[0];
  if (!port) throw new Error("live-host.js did not announce itself with a MessagePort");
  ports.push(port);
  const received: any[] = [];
  port.onmessage = (event) => received.push(event.data);
  port.postMessage({ type: "studio-init", status: "ready", notes: {}, theme: "dark", paper: "light", sources: [], history: [], ...input });
  await new Promise((resolve) => setTimeout(resolve, 40));
  return { env, received, listeners, errors, port };
}

const blocks = [
  { id: "h1", text: "Uvod", level: 1 },
  { id: "1/a", text: "Prvi odlomak o vrtovima." },
  { id: "q\"2", text: "Drugi odlomak o plodovima." },
];

it("live-host gives the teacher Studio blocks, sources and the selection in the shape the home expects", async () => {
  const { env } = await open({
    title: "Rad o vrtovima", version: 2, blocks, selected: "q\"2", offset: 6, quote: "odlomak",
    sources: [{ id: "s/1", name: "Autor, 2020", who: "Autor", year: "2020", blocks: ["q\"2", "nema"] }],
    history: [{ version: 1, when: "ponedjeljak" }, { version: 2, when: "utorak" }],
  });
  const model = env.D30.host.read();
  expect(model.title).toBe("Rad o vrtovima");
  expect(model.blocks.map((b: any) => ({ id: b.id, text: b.text }))).toEqual([
    { id: alias("1/a"), text: "Prvi odlomak o vrtovima." },
    { id: alias("q\"2"), text: "Drugi odlomak o plodovima." },
  ]);
  expect(model.sources).toEqual([expect.objectContaining({ id: "ref" + alias("s/1"), name: "Autor, 2020", who: "Autor", year: "2020", blocks: [alias("q\"2")] })]);
  expect(env.D30.host.prepare()).toEqual({ id: alias("q\"2"), offset: 6, quote: "odlomak" });
  // No identifier of the app reaches an attribute: every id in the DOM is the safe alias.
  expect(document.querySelector(".d30")!.innerHTML).not.toContain("q\"2");
});

it("shows text from the work as plain text in the title, quote and chapter row, never as markup", async () => {
  const { env } = await open({
    title: hostile, blocks: [{ id: "h1", text: hostile, level: 1 }, { id: "p1", text: `${hostile} i nastavak.` }],
    selected: "p1", offset: 0, quote: hostile,
    sources: [{ id: "s1", name: hostile, who: hostile, year: "2020", blocks: ["p1"] }],
  });
  const shell = document.querySelector(".d30")!;
  expect(shell.querySelector(".su-citat")!.textContent).toBe(hostile);
  expect(shell.querySelector(".su-rad")!.textContent).toBe(hostile);
  expect(env.D30.host.read().sources[0].name).toBe(hostile);
  expect(shell.querySelector("img[src=x], [onerror]")).toBeNull();
  expect(shell.innerHTML).not.toContain("<img src=x");
  expect(shell.querySelector(".su-pocetna h1")!.textContent).toContain("Što želiš s ovim dijelom?");
});

it("puts the student's name before the title only when the app sends one, and only as text", async () => {
  await open({ title: "Naslov rada", author: "Ime Prezime", blocks: [{ id: "p1", text: "Tekst." }] });
  expect(document.querySelector(".su-rad")!.textContent).toBe("Ime Prezime, Naslov rada");
});

it("shows only the title when the app sends no name, as with anonymous grading", async () => {
  await open({ title: "Naslov rada", blocks: [{ id: "p1", text: "Tekst." }] });
  expect(document.querySelector(".su-rad")!.textContent).toBe("Naslov rada");
});

it("shows a hostile name as text", async () => {
  await open({ title: "Naslov", author: hostile, blocks: [{ id: "p1", text: "Tekst." }] });
  expect(document.querySelector(".su-rad")!.textContent).toBe(`${hostile}, Naslov`);
  expect(document.querySelector(".su-rad img, .su-rad [onerror]")).toBeNull();
});

it("continues at a chapter whose title carries quotes and markup, as text", async () => {
  const { env } = await open({
    title: "Rad", blocks: [{ id: "h1", text: hostile, level: 1 }, { id: "p1", text: "Tekst odlomka." }],
    notes: { continuity: { teacher: { id: alias("p1") } } },
  });
  const rows = document.querySelector(".d30")!.querySelector(".su-vrh")!;
  expect(rows.textContent).toContain(`Nastavi u dijelu „${hostile}”.`);
  expect(document.querySelector(".d30 img[src=x], .d30 [onerror]")).toBeNull();
  expect(env.D30.host.read().blocks[0].id).toBe(alias("p1"));
});

it("offers only the views the app lists, and the frame can ask for no other", async () => {
  const { env, received } = await open({ title: "Rad", blocks, views: ["diff", "nepoznato", "receipt"] });
  expect(env.D30.host.views()).toEqual(["diff", "receipt"]);
  expect([...document.querySelectorAll(".d30 [data-pogled]")].map((b) => (b as HTMLElement).dataset.pogled)).toEqual(["diff", "receipt"]);
  expect(env.D30.host.view("remarks")).toBe(false);
  expect(env.D30.host.view("nepoznato")).toBe(false);
  expect(received.filter((m) => m.type === "studio-view")).toEqual([]);
  expect(env.D30.host.view("diff")).toBe(true);
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(received.filter((m) => m.type === "studio-view")).toEqual([{ type: "studio-view", view: "diff" }]);
});

it("drops the whole views section when this role has none", async () => {
  await open({ title: "Rad", blocks });
  expect(document.querySelector(".d30 .su-pogledi")).toBeNull();
});

it("opens the defence directly when the app asks for it, and the home for anything else", async () => {
  await open({ title: "Rad", blocks, tool: "live" });
  expect(document.querySelector(".d30")!.classList.contains("d-home")).toBe(false);
  await open({ title: "Rad", blocks, tool: "nesto-drugo" });
  expect(document.querySelector(".d30")!.classList.contains("d-home")).toBe(true);
});

it("keeps every action of the old header: the same data-sys set, moved into the new header with their listeners", async () => {
  const sys = (root: ParentNode) => [...new Set([...root.querySelectorAll("[data-sys]")].map((el) => (el as HTMLElement).dataset.sys))].sort();
  await open({ title: "Rad", blocks }, { header: false });
  const before = sys(document);
  expect(before).toEqual(expect.arrayContaining(["close", "work-replay", "teacher", "replay", "comment", "rehearse", "example", "native"]));
  await open({ title: "Rad", blocks });
  const head = document.querySelector(".d30 .d-head")!;
  expect(head.querySelector(".su-glava")).toBeTruthy();
  // „Reprodukcija rada” (header) and „Reprodukcija” (menu) both call host.replay for the selected paragraph, so the window keeps one row: the menu one, named „Reprodukcija rada”.
  expect(sys(document)).toEqual(before.filter((name) => name !== "work-replay"));
  const more = head.querySelector<HTMLButtonElement>("[data-sys=teacher]")!;
  expect(more.textContent).toContain("Više");
  expect(head.querySelector(".su-glava")!.contains(more)).toBe(true);
  expect(head.querySelector("#d-teacher")!.hasAttribute("hidden")).toBe(true);
  expect(more.classList.contains("d-role")).toBe(false);
  // Header is the mark, Studio, title, Više and X only; the work replay is a row inside the Više window.
  expect(more.querySelector("svg")).toBeNull();
  const header = head.querySelector(".su-glava")!;
  expect(header.querySelector(":scope > [data-sys=work-replay]")).toBeNull();
  expect(head.querySelector("[data-sys=work-replay]")).toBeNull();
  const replay = head.querySelector<HTMLElement>("dialog.su-vise [data-sys=replay]")!;
  expect(replay.classList.contains("su-red")).toBe(true);
  expect(replay.textContent).toContain("Reprodukcija rada");
  expect([...head.querySelectorAll("dialog.su-vise button")].filter((row) => /Reprodukcij/.test(row.textContent ?? ""))).toHaveLength(1);
  // The row keeps the old header button's disabled state: nothing to replay, nothing to click.
  expect((replay as HTMLButtonElement).disabled).toBe(false);
  for (const row of head.querySelectorAll("dialog.su-vise #d-teacher button:not(.su-vise-x)")) expect(row.classList.contains("su-red")).toBe(true);
  // „Više” is a window in the prototype's dialog style: core.js still owns #d-teacher, the dialog follows it.
  const window_ = head.querySelector<HTMLDialogElement>("dialog.su-vise")!;
  expect(window_.contains(head.querySelector("#d-teacher"))).toBe(true);
  expect(window_.open).toBe(false);
  more.click();
  await new Promise((resolve) => setTimeout(resolve, 10));
  expect(head.querySelector("#d-teacher")!.hasAttribute("hidden")).toBe(false);
  expect(window_.open).toBe(true);
  head.querySelector<HTMLButtonElement>(".su-vise-x")!.click();
  await new Promise((resolve) => setTimeout(resolve, 10));
  expect(window_.open).toBe(false);
  expect(head.querySelector("#d-teacher")!.hasAttribute("hidden")).toBe(true);
  expect(more.getAttribute("aria-expanded")).toBe("false");
});

it("disables the single replay row while the work has no text", async () => {
  await open({ title: "Rad", blocks: [] });
  const replay = document.querySelector<HTMLButtonElement>("dialog.su-vise [data-sys=replay]")!;
  expect(replay.textContent).toContain("Reprodukcija rada");
  expect(replay.disabled).toBe(true);
});

it("finds a tool by its number and by its exact title field name", async () => {
  const { env } = await open({ title: "Rad", blocks });
  const search = document.querySelector<HTMLInputElement>('.d30 input[type=search]')!;
  expect(search.getAttribute("aria-label")).toBe("Pretraži sve alate");
  const target = env.D30.entries.find((entry: any) => String(entry.n).split(", ").includes("28"));
  search.value = "28";
  search.dispatchEvent(new Event("input"));
  const shown = [...document.querySelectorAll<HTMLElement>(".d30 .su-popis button:not([hidden])")].map((b) => b.dataset.dgo);
  expect(shown).toContain(target.id);
  for (const id of shown) expect(String(env.D30.entries.find((entry: any) => entry.id === id).n).split(", ")).toContain("28");
});

it("tells the truth about where notes go in every saving state", async () => {
  const text = () => document.querySelector(".d30 [data-save-home]")!.textContent ?? "";
  const { port, errors } = await open({ title: "Rad", blocks, status: "ready" });
  // Notes are private notes on the server; the prototype's "na ovom uređaju" is not true here.
  expect(document.body.textContent).not.toContain("na ovom uređaju");
  expect(text()).toBe("Bilješke Studija spremaju se privatno na poslužitelju.");
  expect(document.querySelector("[data-save-label]")!.textContent).toBe("Privatno spremanje je uključeno.");
  const states: [string, string][] = [
    ["saving", "Bilješke Studija spremaju se privatno na poslužitelju."],
    ["saved", "Bilješke Studija spremaju se privatno na poslužitelju."],
    ["offline", "Bilješke nisu učitane. Ponovno otvori Studio za novi pokušaj."],
    ["conflict", "Spremljene bilješke razlikuju se od nacrta. Kopiraj svoje bilješke prije ponovnog učitavanja."],
    ["retry", "Promjene nisu spremljene."],
    ["limit", "Promjene nisu spremljene. Skrati bilješke."],
    ["expired", "Provjeri prijavu. Nove bilješke nisu spremljene."],
  ];
  for (const [status, expected] of states) {
    port.postMessage({ type: "studio-status", status });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(text(), status).toBe(expected);
    expect(document.body.textContent, status).not.toContain("na ovom uređaju");
  }
  expect(errors).toEqual([]);
});

it("keeps the comment button reachable for core.js with Više closed and after the header is redrawn", async () => {
  const { env, errors } = await open({ title: "Rad", blocks });
  const head = () => document.querySelector(".d30 .d-head")!;
  const comment = () => head().querySelector<HTMLButtonElement>("[data-sys=comment]");
  const dialog = () => head().querySelector<HTMLDialogElement>("dialog.su-vise")!;
  // The two bare lookups in core.js (lines 278 and 387) are head.querySelector("[data-sys=comment]").hidden = ...
  expect(comment()).toBeTruthy();
  expect(dialog().open).toBe(false);
  expect(dialog().contains(comment())).toBe(true);
  for (let round = 0; round < 3; round += 1) {
    comment()!.hidden = false;
    expect(comment()!.hidden).toBe(false);
    comment()!.hidden = true;
    // A render redraws head.innerHTML; the header observer rebuilds the Više window around the same nodes.
    env.D30.open(env.D30.entries[round % env.D30.entries.length].id);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(head().querySelectorAll("dialog.su-vise").length).toBe(1);
    expect(head().querySelectorAll("[data-sys=comment]").length).toBe(1);
    expect(dialog().open).toBe(false);
    expect(dialog().contains(comment())).toBe(true);
    expect(() => { comment()!.hidden = false; }).not.toThrow();
  }
  expect(errors).toEqual([]);
});

it("shows the comment row when a paragraph is selected on open and keeps the old state without one", async () => {
  const { errors } = await open({ title: "Rad", blocks, selected: "q\"2", offset: 6, quote: "odlomak" });
  const comment = document.querySelector<HTMLButtonElement>(".d30 .d-head [data-sys=comment]")!;
  expect(comment.closest("dialog.su-vise")).toBeTruthy();
  expect(comment.hidden).toBe(false);
  // Without an explicit selection core.js decides; the moved button must end in the same state as in the old header.
  await open({ title: "Rad", blocks }, { header: false });
  const old = document.querySelector<HTMLButtonElement>(".d30 .d-head [data-sys=comment]")!.hidden;
  await open({ title: "Rad", blocks });
  expect(document.querySelector<HTMLButtonElement>(".d30 .d-head [data-sys=comment]")!.hidden).toBe(old);
  expect(errors).toEqual([]);
});
it("restores focus only to a moved header button, never to a field the teacher is typing in", async () => {
  const { env } = await open({ title: "Rad", blocks });
  const head = () => document.querySelector(".d30 .d-head")!;
  const active = () => document.activeElement as HTMLElement | null;
  // Case 1: core.js focuses the fresh Više button right after redrawing the header; the observer then moves it.
  env.D30.open(env.D30.entries[0].id);
  head().querySelector<HTMLButtonElement>("[data-sys=teacher]")!.focus();
  await new Promise((resolve) => setTimeout(resolve, 30));
  expect(active()).toBe(head().querySelector("[data-sys=teacher]"));
  // Case 2: focus sits in a text field outside the header when the header is rebuilt: it must stay there.
  env.D30.open(env.D30.entries[1].id);
  await new Promise((resolve) => setTimeout(resolve, 30));
  const field = document.createElement("input");
  document.querySelector(".d30")!.append(field);
  env.D30.open(env.D30.entries[2].id);
  field.focus();
  await new Promise((resolve) => setTimeout(resolve, 30));
  expect(active()).toBe(field);
  field.remove();
});

it("sets the theme from the address before first paint and accepts only light or dark", () => {
  const run = (search: string) => {
    document.documentElement.dataset.theme = "dark";
    const env = vm.createContext({ document, location: { search } });
    vm.runInContext(readFileSync(join(dir, "studio/tema.js"), "utf8"), env);
    return document.documentElement.dataset.theme;
  };
  expect(run("?tema=light")).toBe("light");
  expect(run("?x=1&tema=light")).toBe("light");
  expect(run("?tema=dark")).toBe("dark");
  expect(run("")).toBe("dark");
  expect(run("?tema=%3Cscript%3E")).toBe("dark");
  expect(run("?tema=lightx")).toBe("dark");
  document.documentElement.removeAttribute("data-theme");
});

it("closes the Više window in the same step as Esc, X or the backdrop and gives focus to the Više button; after a row action focus stays where the action put it", async () => {
  const { env } = await open({ title: "Rad", blocks });
  env.D30.open(env.D30.entries[0].id); // shows the shell: jsdom cannot focus a field inside the hidden one
  const head = document.querySelector(".d30 .d-head")!;
  const dialog = head.querySelector<HTMLDialogElement>("dialog.su-vise")!;
  const menu = head.querySelector<HTMLElement>("#d-teacher")!;
  const button = head.querySelector<HTMLButtonElement>("[data-sys=teacher]")!;
  const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
  const opened = async () => { button.click(); await settle(); expect(dialog.open).toBe(true); };
  // Esc: the window is closed and the menu hidden before this call returns, and focus is on the button.
  await opened();
  dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  expect(dialog.open).toBe(false);
  expect(menu.hasAttribute("hidden")).toBe(true);
  expect(document.activeElement).toBe(button);
  // X and the backdrop do the same.
  for (const close of [() => head.querySelector<HTMLButtonElement>(".su-vise-x")!.click(), () => dialog.click()]) {
    await opened();
    (document.activeElement as HTMLElement).blur();
    close();
    expect(dialog.open).toBe(false);
    expect(menu.hasAttribute("hidden")).toBe(true);
    expect(document.activeElement).toBe(button);
  }
  // A row action closes the window and leaves focus where the action put it: here in a field the teacher types in, never on the Više button.
  await opened();
  const field = document.createElement("input");
  document.body.append(field); // the row's own action may close the shell, so the field lives outside it
  dialog.querySelector<HTMLButtonElement>("[data-sys=native]")!.click();
  field.focus();
  await settle();
  expect(dialog.open).toBe(false);
  expect(menu.hasAttribute("hidden")).toBe(true);
  expect(document.activeElement).not.toBe(button);
  expect(document.activeElement).toBe(field);
  field.remove();
});

it("stops saying saved as soon as a newer change is on its way to the host", async () => {
  const label = () => document.querySelector("[data-save-label]")!.textContent;
  const { env, received, port, errors } = await open({ title: "Rad", blocks, status: "saved" });
  expect(label()).toBe("Spremljeno.");
  env.D30.host.save("{}", "Pojam je spremljen.", () => true);
  expect(label()).toBe("Spremam…");
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(received.at(-1)?.type).toBe("studio-save");
  // A blocked copy is not being written, so it keeps saying why.
  port.postMessage({ type: "studio-status", status: "conflict" });
  await new Promise((resolve) => setTimeout(resolve, 20));
  env.D30.host.save("{}", "Pojam je spremljen.", () => true);
  expect(document.querySelector("[data-save-home]")!.textContent).toMatch(/razlikuju/);
  expect(errors).toEqual([]);
});
