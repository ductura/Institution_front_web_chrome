// @vitest-environment jsdom
// WEB-V17-TEMPLATE-ADMIN in the browser: react-dom/client over a stubbed fetch with invented answers.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PAGES, type Page } from "../../../routes";
import { HostContext } from "../../context";
import FacultySettingsRoute from "../faculty-settings/routes";

// The date formatters read the person's region from the personal settings; no answer from the server here, so the
// defaults hold and the stubbed fetch below only sees the calls of the page itself.
vi.mock("../../settings/personal/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../settings/personal/store")>();
  const store = original.createPersonalStore({ read: async () => ({ kind: "unavailable" }), save: async () => ({ kind: "failed" }) }, null, null);
  return { ...original, personalStore: () => store };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const v1 = { version: 1, effectiveFrom: "2026-10-01T10:00:00.000Z", titlePage: ["title", "author"], sections: [{ title: "Uvod", hint: "Cilj rada" }], citationStyle: "fpzg" };
const v2 = { ...v1, version: 2, titlePage: ["title"] };

type Call = { method: string; url: string; body: unknown };
function stub(handlers: { styles?: string[]; get: (type: string) => Response; put?: (body: unknown, type: string) => Response | Promise<Response> }) {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(String(input), init);
    if (new URL(request.url).pathname.endsWith("/settings/catalogue")) {
      return Response.json({ keys: [{ key: "citation.style", kind: "enum", levels: ["institution"], default: "apa", values: handlers.styles ?? ["fpzg", "apa"] }] });
    }
    const type = new URL(request.url).pathname.split("/").at(-2)!;
    const body = request.method === "PUT" ? JSON.parse(await request.text()) : undefined;
    calls.push({ method: request.method, url: request.url, body });
    return request.method === "PUT" ? handlers.put!(body, type) : handlers.get(type);
  });
  return calls;
}
async function mount() {
  const page = PAGES.find((p) => p.path === "/ustanova/predlozak-rada") as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role: "admin", institution: null } }, createElement(FacultySettingsRoute, { view: "work-template" }))); });
  await settle();
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; vi.unstubAllGlobals(); });
const text = () => host!.textContent ?? "";
const button = (label: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent === label) as HTMLButtonElement;
const click = async (label: string) => { await act(async () => { button(label).click(); }); await settle(); };
function type(input: HTMLInputElement, value: string) {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => { set.call(input, value); input.dispatchEvent(new Event("input", { bubbles: true })); });
}
const inputByLabel = (label: string, nth = 0) =>
  [...host!.querySelectorAll("label")].filter((l) => l.textContent === label).map((l) => document.getElementById(l.htmlFor) as HTMLInputElement)[nth]!;
async function pick(value: string) {
  const select = host!.querySelector("select") as HTMLSelectElement;
  await act(async () => { select.value = value; select.dispatchEvent(new Event("change", { bubbles: true })); });
  await settle();
}

/** The controls the person could still change: a field inside a disabled fieldset is locked too. */
const open = () => [...host!.querySelectorAll<HTMLElement>("input, select, textarea")].filter((el) => !el.matches(":disabled, fieldset:disabled *"));

describe("Predložak rada", () => {
  it("prikazuje verziju na snazi i povijest za zadanu vrstu rada", async () => {
    const calls = stub({ get: () => Response.json({ current: v2, versions: [v1, v2] }) });
    await mount();
    expect(host!.querySelector("h1")?.textContent).toBe("Predložak rada");
    expect(calls[0]!.url).toContain("/api/v1/institution/work-templates/short_paper/v2");
    expect(text()).toContain("Verzija 2");
    expect(text()).toContain("Uvod");
    expect(host!.querySelectorAll("tbody tr")).toHaveLength(2);
  });

  it("promjena vrste rada čita predložak te vrste", async () => {
    const calls = stub({ get: (type) => Response.json(type === "essay" ? { current: null, versions: [] } : { current: v1, versions: [v1] }) });
    await mount();
    await pick("essay");
    expect(calls.map((c) => c.url.split("/").at(-2))).toEqual(["short_paper", "essay"]);
    expect(text()).toContain("još nije spremljen");
    expect(text()).not.toContain("Verzija 1");
  });

  it("sprema s expectedVersion; ne šalje ništa za prazan naziv odjeljka", async () => {
    const calls = stub({ get: () => Response.json({ current: v1, versions: [v1] }), put: () => Response.json({ ...v1, version: 2 }) });
    await mount();
    await click("Dodaj odjeljak");
    await click("Spremi novu verziju");
    expect(text()).toContain("Naziv odjeljka je obavezan");
    expect(calls.filter((c) => c.method === "PUT")).toHaveLength(0);
    type(inputByLabel("Naziv odjeljka", 1), "Zaključak");
    await click("Spremi novu verziju");
    const put = calls.filter((c) => c.method === "PUT");
    expect(put).toHaveLength(1);
    expect(put[0]!.url).toContain("/short_paper/v2");
    expect(put[0]!.body).toEqual({ expectedVersion: 1, titlePage: ["title", "author"], sections: [{ title: "Uvod", hint: "Cilj rada" }, { title: "Zaključak", hint: "" }], citationStyle: "fpzg" });
    expect(text()).toContain("spremljen na poslužitelju kao verzija 2.");
  });

  it("sprema odabrani stil navođenja, a prazan odabir šalje null (postavka ustanove)", async () => {
    const styled = { ...v2, citationStyle: "ieee" };
    let gets = 0;
    const calls = stub({
      get: () => Response.json(++gets === 1 ? { current: v1, versions: [v1] } : { current: styled, versions: [v1, styled] }),
      put: () => Response.json(styled),
    });
    await mount();
    expect(text()).toContain("Stil navođenja: FPZG");
    const style = () => inputByLabel("Stil navođenja") as unknown as HTMLSelectElement;
    expect([...style().options].map((o) => o.textContent)).toEqual(["Prema postavci ustanove", "FPZG", "APA", "Chicago", "IEEE", "Vancouver", "Fusnote"]);
    const choose = (value: string) => act(async () => { style().value = value; style().dispatchEvent(new Event("change", { bubbles: true })); });
    await choose("ieee");
    await click("Spremi novu verziju");
    expect(text()).toContain("Stil navođenja: IEEE");
    expect(style().value).toBe("ieee");
    await choose("");
    await click("Spremi novu verziju");
    expect(calls.filter((c) => c.method === "PUT").map((c) => (c.body as { citationStyle: unknown }).citationStyle)).toEqual(["ieee", null]);
  });

  it("ne dopušta 31. odjeljak i ne šalje nepromijenjen predložak", async () => {
    const calls = stub({ get: () => Response.json({ current: v1, versions: [v1] }), put: () => Response.json(v2) });
    await mount();
    for (let i = 0; i < 35; i++) if (!button("Dodaj odjeljak").disabled) await click("Dodaj odjeljak");
    expect(host!.querySelectorAll("fieldset")).toHaveLength(31); // 30 sections + the title-page group
    expect(button("Dodaj odjeljak").disabled).toBe(true);
    await click("Vrati na verziju na snazi");
    await click("Spremi novu verziju");
    expect(text()).toContain("Nema promjena");
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
  });

  it("konflikt 409 prikazuje poruku i učitava verziju na snazi", async () => {
    let gets = 0;
    stub({
      get: () => Response.json(++gets === 1 ? { current: v1, versions: [v1] } : { current: v2, versions: [v1, v2] }),
      put: () => Response.json({ error: "conflict" }, { status: 409 }),
    });
    await mount();
    await click("Dodaj odjeljak");
    type(inputByLabel("Naziv odjeljka", 1), "Zaključak");
    await click("Spremi novu verziju");
    expect(text()).toContain("Predložak je u međuvremenu promijenjen");
    expect(text()).toContain("Verzija 2");
    expect(gets).toBe(2);
  });

  it("403 pokazuje da predložak vidi samo administrator, bez obrasca", async () => {
    stub({ get: () => Response.json({ error: "forbidden" }, { status: 403 }) });
    await mount();
    expect(text()).toContain("Nemate pristup ovom prikazu");
    expect(text()).not.toContain("samo administrator");
    expect([...host!.querySelectorAll("a")].map((a) => a.textContent)).toContain("Natrag na moj prostor");
    expect(button("Spremi novu verziju")).toBeUndefined();
  });

  it("greška poslužitelja nije 'nema predloška' i nudi ponovni pokušaj", async () => {
    stub({ get: () => new Response("{}", { status: 503 }) });
    await mount();
    expect(text()).toContain("trenutačno nije dostupan");
    expect(text()).not.toContain("još nije spremljen");
    expect(button("Pokušaj ponovno")).toBeTruthy();
  });

  // ARH-W2: the outcome and the entry outlive a failed or changed reread.
  it.each(["harvard", "iso690"])("odabire i čita spremljeni %s iz potvrđenog kataloga", async (citationStyle) => {
    let saved = false;
    const current = { ...v2, citationStyle };
    const calls = stub({
      styles: ["apa", citationStyle, "mla"],
      get: () => Response.json(saved ? { current, versions: [v1, current] } : { current: v1, versions: [v1] }),
      put: () => { saved = true; return Response.json(current); },
    });
    await mount();
    const style = () => inputByLabel("Stil navođenja") as unknown as HTMLSelectElement;
    expect([...style().options].map((o) => o.value).filter((value) => ["harvard", "iso690", "mla"].includes(value))).toEqual([citationStyle]);
    await act(async () => { style().value = citationStyle; style().dispatchEvent(new Event("change", { bubbles: true })); });
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
    await click("Spremi novu verziju");
    expect(calls.filter((c) => c.method === "PUT").map((c) => c.body)).toEqual([
      { expectedVersion: 1, titlePage: v1.titlePage, sections: v1.sections, citationStyle },
    ]);
    expect(style().value).toBe(citationStyle);
    expect(style().selectedOptions[0]?.disabled).toBe(false);
    expect(text()).toContain("Verzija 2");
  });

  const chooseStyle = (value: string) => act(async () => {
    const select = inputByLabel("Stil navođenja");
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });

  function conflict(current: typeof v1) {
    let gets = 0;
    return stub({
      styles: ["apa", "harvard", "iso690"],
      get: () => Response.json(++gets === 1 ? { current: v1, versions: [v1] } : { current, versions: [v1, current] }),
      put: () => Response.json({ error: "conflict" }, { status: 409 }),
    });
  }

  it("409 nakon promjene samo stila preuzima novu naslovnicu i dodani odjeljak", async () => {
    const sections = [...v1.sections, { title: "Rezultati", hint: "Tablica" }];
    const calls = conflict({ ...v2, sections });
    await mount();
    await chooseStyle("harvard");
    await click("Spremi novu verziju");
    expect(inputByLabel("Naziv odjeljka", 1).value).toBe("Rezultati");
    expect(inputByLabel("Stil navođenja").value).toBe("harvard");
    await click("Spremi novu verziju");
    expect(calls.filter((c) => c.method === "PUT")[1]?.body).toEqual({
      expectedVersion: 2, citationStyle: "harvard", titlePage: v2.titlePage, sections,
    });
  });

  it("409 poslije vraćanja početnog stila preuzima tuđi odabir", async () => {
    const calls = conflict({ ...v2, citationStyle: "iso690" });
    await mount();
    await chooseStyle("harvard");
    await chooseStyle("fpzg");
    type(inputByLabel("Naziv odjeljka"), "Sažetak");
    await click("Spremi novu verziju");
    expect(inputByLabel("Stil navođenja").value).toBe("iso690");
    await click("Spremi novu verziju");
    expect(calls.filter((c) => c.method === "PUT")[1]?.body).toEqual({
      expectedVersion: 2, citationStyle: "iso690", titlePage: v2.titlePage, sections: [{ title: "Sažetak", hint: "Cilj rada" }],
    });
  });

  it("409 traži zasebnu odluku za svaku preklopljenu izmjenu i čuva unos", async () => {
    const sections = [{ title: "Rezultati", hint: "Tablica" }];
    const calls = conflict({ ...v2, sections, citationStyle: "iso690" });
    await mount();
    await chooseStyle("harvard");
    type(inputByLabel("Naziv odjeljka"), "Sažetak");
    await act(async () => { host!.querySelector<HTMLInputElement>("input[type=checkbox]")!.click(); });
    await click("Spremi novu verziju");
    expect(inputByLabel("Naziv odjeljka").value).toBe("Sažetak");
    expect(inputByLabel("Stil navođenja").value).toBe("harvard");
    expect(button("Spremi novu verziju").disabled).toBe(true);
    await click("Spremi novu verziju");
    expect(calls.filter((c) => c.method === "PUT")).toHaveLength(1);
    await click("Preuzmi iz verzije na snazi");
    await click("Zadrži moj unos");
    expect(button("Spremi novu verziju").disabled).toBe(true);
    await click("Preuzmi iz verzije na snazi");
    expect(inputByLabel("Stil navođenja").value).toBe("iso690");
    await click("Spremi novu verziju");
    expect(calls.filter((c) => c.method === "PUT")[1]?.body).toEqual({
      expectedVersion: 2, citationStyle: "iso690", titlePage: v2.titlePage, sections: [{ title: "Sažetak", hint: "Cilj rada" }],
    });
  });

  it("409 zadržava tuđi promijenjeni stil ako je uređivan samo naziv odjeljka", async () => {
    let gets = 0;
    const current = { ...v2, citationStyle: "iso690" };
    const calls = stub({
      styles: ["apa", "iso690"],
      get: () => Response.json(++gets === 1 ? { current: v1, versions: [v1] } : { current, versions: [v1, current] }),
      put: () => Response.json({ error: "conflict" }, { status: 409 }),
    });
    await mount();
    type(inputByLabel("Naziv odjeljka"), "Sažetak");
    await click("Spremi novu verziju");
    expect(inputByLabel("Naziv odjeljka").value).toBe("Sažetak");
    expect(inputByLabel("Stil navođenja").value).toBe("iso690");
    expect(calls.filter((c) => c.method === "PUT")).toHaveLength(1);
    await click("Spremi novu verziju");
    expect(calls.filter((c) => c.method === "PUT")[1]?.body).toMatchObject({ expectedVersion: 2, citationStyle: "iso690", sections: [{ title: "Sažetak" }] });
  });

  it.each(["harvard", "iso690"])("zatečeni %s ostaje vidljiv i sprječava slanje nepodržanog stila", async (citationStyle) => {
    const current = { ...v1, citationStyle };
    const calls = stub({ get: () => Response.json({ current, versions: [current] }) });
    await mount();
    const style = inputByLabel("Stil navođenja") as unknown as HTMLSelectElement;
    expect(style.value).toBe(citationStyle);
    expect(style.selectedOptions[0]?.disabled).toBe(true);
    expect(text()).toContain("još ne može objaviti predložak");
    await click("Dodaj odjeljak");
    expect(button("Spremi novu verziju").disabled).toBe(true);
    await click("Spremi novu verziju");
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
  });

  it("nakon 409 čuva unos i traži novi odabir prije zamjene zatečenog stila", async () => {
    let gets = 0;
    const current = { ...v2, citationStyle: "iso690" };
    const calls = stub({
      get: () => Response.json(++gets === 1 ? { current: v1, versions: [v1] } : { current, versions: [v1, current] }),
      put: () => Response.json({ error: "conflict" }, { status: 409 }),
    });
    await mount();
    await click("Dodaj odjeljak");
    type(inputByLabel("Naziv odjeljka", 1), "Zaključak");
    await click("Spremi novu verziju");
    const style = inputByLabel("Stil navođenja") as unknown as HTMLSelectElement;
    expect(style.value).toBe("iso690");
    expect(button("Spremi novu verziju").disabled).toBe(true);
    await act(async () => { style.value = "apa"; style.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(inputByLabel("Naziv odjeljka", 1).value).toBe("Zaključak");
    await click("Spremi novu verziju");
    expect(calls.filter((c) => c.method === "PUT")[1]?.body).toMatchObject({ expectedVersion: 2, citationStyle: "apa", sections: [{ title: "Uvod" }, { title: "Zaključak" }] });
  });

  it("409 čuva unos u obrascu, a ponovno spremanje šalje novu očekivanu verziju", async () => {
    let gets = 0;
    const calls = stub({
      get: () => Response.json(++gets === 1 ? { current: v1, versions: [v1] } : { current: v2, versions: [v1, v2] }),
      put: () => Response.json({ error: "conflict" }, { status: 409 }),
    });
    await mount();
    await click("Dodaj odjeljak");
    type(inputByLabel("Naziv odjeljka", 1), "Zaključak");
    await click("Spremi novu verziju");
    expect(inputByLabel("Naziv odjeljka", 1)?.value).toBe("Zaključak");
    expect(document.activeElement?.textContent).toContain("Predložak je u međuvremenu promijenjen");
    await click("Spremi novu verziju");
    const puts = calls.filter((c) => c.method === "PUT").map((c) => (c.body as { expectedVersion: number }).expectedVersion);
    expect(puts).toEqual([1, 2]);
  });

  it("nakon spremanja obrazac kreće od spremljene verzije", async () => {
    let gets = 0;
    const calls = stub({
      get: () => Response.json(++gets === 1 ? { current: v1, versions: [v1] } : { current: v2, versions: [v1, v2] }),
      put: () => Response.json(v2),
    });
    await mount();
    await click("Dodaj odjeljak");
    type(inputByLabel("Naziv odjeljka", 1), "Zaključak");
    await click("Spremi novu verziju");
    expect(document.activeElement?.textContent).toContain("kao verzija 2.");
    expect(text()).toContain("Verzija 2");
    expect(inputByLabel("Naziv odjeljka", 1)).toBeFalsy();
    await click("Dodaj odjeljak");
    type(inputByLabel("Naziv odjeljka", 1), "Zaključak");
    await click("Spremi novu verziju");
    expect(calls.filter((c) => c.method === "PUT").map((c) => (c.body as { expectedVersion: number }).expectedVersion)).toEqual([1, 2]);
  });

  // Saved, the page could not refresh, the person kept typing, the next save was refused as out of date, and only then
  // did a refresh succeed. The late refresh must not take the new entry with it.
  it("spremljeno ostaje rečeno kad osvježavanje padne, a noviji unos preživi 409 i kasnije osvježavanje", async () => {
    let gets = 0;
    let puts = 0;
    stub({
      get: () => (++gets === 2 ? new Response("{}", { status: 503 }) : Response.json(gets === 1 ? { current: v1, versions: [v1] } : { current: v2, versions: [v1, v2] })),
      put: () => (++puts === 1 ? Response.json(v2) : Response.json({ error: "conflict" }, { status: 409 })),
    });
    await mount();
    await click("Dodaj odjeljak");
    type(inputByLabel("Naziv odjeljka", 1), "Zaključak");
    await click("Spremi novu verziju");
    expect(document.activeElement?.textContent).toContain("kao verzija 2.");
    expect(text()).toContain("Prikaz se nije osvježio");
    type(inputByLabel("Naziv odjeljka", 1), "Noviji unos");
    await click("Spremi novu verziju");
    expect(document.activeElement?.textContent).toContain("Predložak je u međuvremenu promijenjen");
    expect(text()).not.toContain("Prikaz se nije osvježio");
    expect(text()).toContain("Verzija 2");
    expect(inputByLabel("Naziv odjeljka", 1)?.value).toBe("Noviji unos");
  });

  it("ručno osvježavanje nakon spremanja učitava novu verziju i čuva noviji unos", async () => {
    let gets = 0;
    stub({
      get: () => (++gets === 2 ? new Response("{}", { status: 503 }) : Response.json(gets === 1 ? { current: v1, versions: [v1] } : { current: v2, versions: [v1, v2] })),
      put: () => Response.json(v2),
    });
    await mount();
    await click("Dodaj odjeljak");
    type(inputByLabel("Naziv odjeljka", 1), "Zaključak");
    await click("Spremi novu verziju");
    type(inputByLabel("Naziv odjeljka", 1), "Noviji unos");
    await click("Osvježi prikaz");
    expect(text()).not.toContain("Prikaz se nije osvježio");
    expect(text()).toContain("Verzija 2");
    expect(inputByLabel("Naziv odjeljka", 1)?.value).toBe("Noviji unos");
  });

  it("503 pri spremanju ne tvrdi da predložak nije spremljen i čuva unos", async () => {
    stub({ get: () => Response.json({ current: v1, versions: [v1] }), put: () => Response.json({ error: "unavailable" }, { status: 503 }) });
    await mount();
    await click("Dodaj odjeljak");
    type(inputByLabel("Naziv odjeljka", 1), "Zaključak");
    await click("Spremi novu verziju");
    expect(text()).not.toContain("nije spremljen");
    expect(document.activeElement?.textContent).toContain("Nije potvrđeno je li predložak spremljen na poslužitelju");
    expect(inputByLabel("Naziv odjeljka", 1).value).toBe("Zaključak");
  });

  it("403 pri spremanju čuva unos", async () => {
    stub({ get: () => Response.json({ current: v1, versions: [v1] }), put: () => Response.json({ error: "forbidden" }, { status: 403 }) });
    await mount();
    await click("Dodaj odjeljak");
    type(inputByLabel("Naziv odjeljka", 1), "Zaključak");
    await click("Spremi novu verziju");
    expect(inputByLabel("Naziv odjeljka", 1)?.value).toBe("Zaključak");
    expect(document.activeElement?.textContent).toContain("Nemate pravo na ovu radnju");
  });

  it("dok spremanje traje ništa se ne može mijenjati, a nakon odbijanja unos ostaje i opet je otvoren", async () => {
    let answer!: (response: Response) => void;
    const held = new Promise<Response>((done) => { answer = done; });
    const calls = stub({ get: () => Response.json({ current: v1, versions: [v1] }), put: () => held });
    await mount();
    await click("Dodaj odjeljak");
    type(inputByLabel("Naziv odjeljka", 1), "Zaključak");
    const before = open().length;
    await click("Spremi novu verziju");
    expect(open()).toEqual([]);
    expect(button("Dodaj odjeljak").disabled).toBe(true);
    await act(async () => { host!.querySelector<HTMLButtonElement>("button[aria-busy='true']")!.click(); });
    expect(calls.filter((c) => c.method === "PUT")).toHaveLength(1);
    await act(async () => { answer(Response.json({ error: "forbidden" }, { status: 403 })); });
    await settle();
    expect(open()).toHaveLength(before);
    expect(inputByLabel("Naziv odjeljka", 1).value).toBe("Zaključak");
  });
});
