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
afterEach(() => {
  for (const port of ports.splice(0)) port.close();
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
  const env = vm.createContext({
    document, MutationObserver, NodeFilter, MessageChannel, URL, Event, queueMicrotask, setTimeout, clearTimeout,
    localStorage: window.localStorage, ResizeObserver: undefined, console,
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
  return { env, received, listeners };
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
  expect(sys(document)).toEqual(before);
  const more = head.querySelector<HTMLButtonElement>("[data-sys=teacher]")!;
  expect(more.textContent).toContain("Više");
  expect(head.querySelector(".su-glava")!.contains(more)).toBe(true);
  expect(head.querySelector("#d-teacher")!.hasAttribute("hidden")).toBe(true);
  expect(more.classList.contains("d-role")).toBe(false);
  // Header is the mark, Studio, title, Više and X only; the work replay is a row inside the Više window.
  expect(more.querySelector("svg")).toBeNull();
  const header = head.querySelector(".su-glava")!;
  expect(header.querySelector(":scope > [data-sys=work-replay]")).toBeNull();
  const replay = head.querySelector<HTMLElement>("dialog.su-vise [data-sys=work-replay]")!;
  expect(replay.classList.contains("su-red")).toBe(true);
  expect(replay.textContent).toContain("Reprodukcija rada");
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
