// @vitest-environment jsdom
import { getSchema } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createEditorExtensionsV2 } from "@/editor";
import { LEKTA } from "../../lekta/izvori/model";
import OwnSourcesCheck from "./OwnSourcesCheck";
import { readSource } from "./read-source";
import { createOwnSources } from "./store";
import type { PdfOpener } from "../source-search/read-pdf";

const session = vi.hoisted(() => ({ signedOut: false }));
vi.mock("@/components/editor/LocalDocument", () => ({ useLocalSignedOutIfAny: () => session.signedOut }));

// Ogledni tekst. Lekta's real comparison runs: jsdom has no Worker, so its own main-thread path gives the same result.
const SHARED = "ogledna rečenica o mjerenju protoka vode u gradskom vodovodu tijekom ljetnih mjeseci pokazuje stabilan rast potrošnje";
const schema = getSchema(createEditorExtensionsV2());
const documentOf = (...texts: string[]) => schema.nodeFromJSON({ type: "doc", attrs: { sources: [] },
  content: texts.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })) });
const WORK = documentOf("Uvodni odlomak.", `Kaže se da ${SHARED} u svim četvrtima. Izmjereno je 42 kW i 310 mm.`);
/** A PDF whose pages are the lines of the file. */
const open: PdfOpener = async (bytes) => {
  const pages = new TextDecoder().decode(bytes).split("\n");
  return { count: pages.length, page: async () => { throw new Error("no canvas"); }, text: async (n: number) => [{ str: pages[n - 1]!, hasEOL: false }], close: () => {} } as unknown as Awaited<ReturnType<PdfOpener>>;
};

let root: Root, host: HTMLElement, sent = 0;
beforeEach(() => {
  sent = 0;
  session.signedOut = false;
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", async () => { sent += 1; return new Response("{}"); });
  vi.stubGlobal("XMLHttpRequest", class { constructor() { sent += 1; } });
  vi.stubGlobal("indexedDB", { open: () => { sent += 1; return {}; } });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { sent += 1; });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function setup(doc = WORK) {
  const editor = { state: { doc }, isDestroyed: false };
  const store = createOwnSources({ read: (file, stopped) => readSource(file, stopped, open), door: LEKTA });
  const onShow = vi.fn();
  const render = () => act(async () => { root.render(createElement(OwnSourcesCheck, { editor: editor as never, doc: editor.state.doc, onShow, store })); });
  const add = async (...files: File[]) => {
    const input = host.querySelector("input")!;
    Object.defineProperty(input, "files", { configurable: true, value: files });
    await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
    await vi.waitFor(() => expect(store.get().reading).toBeNull());
    await render();
  };
  return { editor, store, onShow, render, add };
}
const button = (name: string) => [...host.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name);
const press = (name: string) => act(async () => { button(name)!.click(); });
const compare = async () => { await press("Usporedi rad s izvorima"); await vi.waitFor(async () => { await act(async () => {}); expect(button("Prekini")).toBeUndefined(); }); };
const pdf = (name: string, ...pages: string[]) => new File([pages.join("\n")], name, { type: "application/pdf" });

it("shows the place in the work and the page of the source, and selects it in the work", async () => {
  const { onShow, render, add } = setup();
  await render();
  expect(button("Usporedi rad s izvorima")).toBeUndefined();
  await add(pdf("vodovod.pdf", "Uvod u izvještaj.", `Prema mjerenju ${SHARED}. Snaga je 42 kW.`));
  await compare();
  const text = host.textContent!;
  expect(text).toContain("Isti tekst bez navodnika (1)");
  expect(text).toContain("vodovod.pdf, 2. stranica datoteke");
  expect(host.querySelector("mark")!.textContent).toBe(SHARED);
  expect(text).toContain("Brojke kojih nema u dodanim izvorima (1)");
  expect(text).toContain("310 mm");
  expect(text).not.toMatch(/prepisan|kopiran|plagij|%/i);
  for (const show of host.querySelectorAll<HTMLButtonElement>('[role="listitem"] button')) await act(async () => { show.click(); });
  expect(onShow.mock.calls.map(([r]) => WORK.textBetween(r.from, r.to))).toEqual([SHARED, "310 mm"]);
  expect(sent).toBe(0);
});

it("says that the work changed after the comparison, and that a text is gone", async () => {
  const { editor, onShow, render, add } = setup();
  await render();
  await add(new File([`${SHARED} i 42 kW, 310 mm.`], "biljeske.txt"));
  await compare();
  expect(host.textContent).toContain("biljeske.txt, 1. odlomak");
  expect(host.textContent).toContain("Sve provjerene brojke nalaze se u dodanim izvorima.");
  expect(host.textContent).not.toContain("Rad je izmijenjen");
  editor.state.doc = documentOf("Sasvim drugi tekst.");
  await render();
  expect(host.textContent).toContain("Rad je izmijenjen nakon usporedbe.");
  await act(async () => { host.querySelector<HTMLButtonElement>('[role="listitem"] button')!.click(); });
  expect(onShow).not.toHaveBeenCalled();
  expect(host.textContent).toContain("Tog teksta više nema u radu.");
});

it.each([
  ["Prosječna ocjena bila je 3,8.", "Prosječna ocjena bila je 4,1."],
  ["U uzorku je bilo 5 škola.", "x 12"],
  ["Bez brojki.", "x 120"],
])("confirms nothing about a work it compared nothing of: %s", async (work, source) => {
  const { render, add } = setup(documentOf(work));
  await render();
  await add(new File([source], "izvor.txt"));
  await compare();
  const text = host.textContent!;
  expect(text).toContain("Nijedna brojka nije provjerena.");
  expect(text).toContain("Provjeravaju se brojke s mjernom jedinicom ili postotkom i cijeli brojevi od 10 do 9999.");
  expect(text).not.toContain("nalaze se u dodanim izvorima");
  expect(text).toContain("Nijedan odlomak nije uspoređen.");
  expect(text).toContain("Odlomci kraći od 15 riječi ne uspoređuju se.");
  expect(text).not.toContain("Nema duljih mjesta");
});

it("reports a decimal whose digits alone are in the source, and says what the comparison leaves out", async () => {
  const { render, add } = setup(documentOf(`Prosjek je 3,85, a ${"ogledna riječ ".repeat(8)}.`));
  await render();
  await add(new File(["Prosjek je 4,85 za 85 ispitanika."], "izvor.txt"));
  await compare();
  expect(host.textContent).toContain("Brojke kojih nema u dodanim izvorima (1)");
  expect(host.textContent).toContain("Ostale provjerite sami.");
  expect(host.textContent).toContain("Nema duljih mjesta s istim tekstom bez navodnika.");
  expect(host.textContent).toContain("Odlomci kraći od 15 riječi ne uspoređuju se.");
});

it("names each file it could not read and keeps the others", async () => {
  const { store, render, add } = setup();
  await render();
  await add(pdf("sken.pdf", "", " "), new File(["x"], "slika.png", { type: "image/png" }), new File(["nije zip"], "rad.docx"), new File(["Tekst."], "dobar.txt"));
  const alerts = [...host.querySelectorAll('[role="alert"]')].map((a) => a.textContent);
  expect(alerts).toEqual([
    "sken.pdf: nema teksta za usporedbu (npr. skenirane stranice).",
    "slika.png: ova vrsta datoteke nije podržana.",
    "rad.docx: datoteka se ne može otvoriti.",
  ]);
  expect(store.get().sources.map((x) => x.name)).toEqual(["dobar.txt"]);
  await press("Ukloni izvor dobar.txt");
  expect(button("Usporedi rad s izvorima")).toBeUndefined();
});

it("forgets the sources when the student is signed out, and the text of the work stays", async () => {
  const { store, render, add, editor } = setup();
  await render();
  await add(new File([SHARED], "a.txt"));
  await compare();
  session.signedOut = true;
  await render();
  expect(store.get()).toMatchObject({ sources: [], outcome: null });
  expect(host.textContent).not.toContain("a.txt");
  expect(button("Dodaj izvore")!.disabled).toBe(true);
  expect(editor.state.doc).toBe(WORK);
});
