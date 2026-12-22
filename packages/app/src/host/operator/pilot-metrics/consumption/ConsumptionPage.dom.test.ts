// @vitest-environment jsdom
// NF-O-POTROSNJA-WEB as it runs in the browser: react-dom/client over a stubbed fetch with invented answers.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PAGES, SECURITY_KEY, type Page } from "../../../../routes";
import { HostContext } from "../../../context";
import { ConsumptionPage } from "./ConsumptionPage";
import { usage } from "./fixtures";
import { consumptionMessages as t } from "./messages.hr";
import { CONSUMPTION } from "./path";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });

function stub(reply: (url: URL) => Response) {
  const urls: string[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = new URL(String(input instanceof Request ? input.url : input), "https://ductura.example.invalid");
    urls.push(url.pathname + url.search);
    return reply(url);
  });
  return urls;
}

async function mount() {
  const page = PAGES.find((p) => p.path === CONSUMPTION) as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role: null, institution: null } }, createElement(ConsumptionPage)));
  });
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null; host = null;
  vi.unstubAllGlobals();
});

const text = () => host!.textContent ?? "";
const field = () => host!.querySelector("input") as HTMLInputElement;
const submit = async (value: string) => {
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    setter.call(field(), value);
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => { host!.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
  await settle();
};
const audit = async () => {
  const r = await axe.run(host!, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } });
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 120) + JSON.stringify(n.any.map((a) => a.relatedNodes?.map((r) => r.html.slice(0, 120))))).join(" | ")}`)).toEqual([]);
};
const monthOf = (url: string) => new URL(url, "https://x.invalid").searchParams.get("month");

describe("Potrošnja po ustanovi", () => {
  it("prije prvog prikaza kaže što napraviti, bez ijednog čitanja", async () => {
    const urls = stub(() => Response.json({}));
    await mount();
    expect(text()).toContain("Odaberite ustanove");
    expect(urls).toEqual([]);
    await audit();
  });

  it("neispravna oznaka se odbija prije čitanja", async () => {
    const urls = stub(() => Response.json({}));
    await mount();
    await submit("Fakultet A");
    expect(text()).toContain("Provjerite: Fakultet, A");
    expect(urls).toEqual([]);
  });

  it("tablica po ustanovi i mjesecu, uz upozorenje kod 80 % mjesta", async () => {
    const urls = stub((url) => {
      const month = url.searchParams.get("month")!;
      const slug = url.pathname.split("/")[5];
      return Response.json(slug === "fakultet-a" && month === lastRequestedMonth ? usage(month, { seats: [85, 100, 0, 20, 0, 5, 0, 5], refused: 4 }) : usage(month));
    });
    await mount();
    await submit("fakultet-a fakultet-b");
    expect(urls).toHaveLength(12);
    expect(host!.querySelectorAll("tbody tr")).toHaveLength(12);
    expect(text()).toContain("Blizu ograničenja mjesta (studenti: 85 od 100)");
    expect(text()).toContain("Ograničenje pomoćnika dosegnuto: odbijeno 4");
    expect(text()).not.toMatch(/%\s*AI|rizik|sumnj/i);
    expect(host!.querySelector('[role="alert"]')).not.toBeNull();
    await audit();
  });

  it("ustanova bez dopuštenja i nepostojeća ustanova imaju svoj tekst, ne prazno stanje", async () => {
    stub((url) => (url.pathname.includes("tudja-ustanova") ? Response.json({}, { status: 403 }) : Response.json({}, { status: 404 })));
    await mount();
    await submit("tudja-ustanova nema-je");
    expect(host!.querySelectorAll("tbody tr")).toHaveLength(12);
    expect(text()).toContain("Nemate pristup");
    expect(text()).toContain("Ustanova nije pronađena");
    expect(text()).not.toContain("Odaberite ustanove");
    await submit("tudja-ustanova");
    expect(text()).toContain("Za pregled potrošnje potreban je pristup");
  });

  it("403 za sve traži pristup operatera i ključ, s poveznicom na sigurnosni ključ", async () => {
    stub(() => Response.json({ error: "forbidden" }, { status: 403 }));
    await mount();
    await submit("fakultet-a");
    expect(text()).toContain(t.deniedAll);
    expect(t.deniedAll).not.toContain("administrator");
    const key = [...host!.querySelectorAll("a")].find((a) => a.textContent?.includes(t.keyLink));
    expect(key?.getAttribute("href")).toBe(`/aplikacija${SECURITY_KEY}`);
    expect(host!.querySelectorAll("tbody tr")).toHaveLength(0);
    await audit();
  });

  it("greška poslužitelja nudi ponovno čitanje koje radi", async () => {
    let fail = true;
    const urls = stub((url) => (fail ? Response.json({}, { status: 503 }) : Response.json(usage(url.searchParams.get("month")!))));
    await mount();
    await submit("fakultet-a");
    expect(text()).toContain("Potrošnja trenutačno nije dostupna");
    fail = false;
    const retry = [...host!.querySelectorAll("button")].find((b) => b.textContent === "Pokušajte ponovno")!;
    await act(async () => { retry.click(); });
    await settle();
    expect(urls.length).toBe(12);
    expect(text()).not.toContain("trenutačno nije dostupna");
    expect(host!.querySelectorAll("tbody tr")).toHaveLength(6);
    await audit();
  });

  it("stanje učitavanja: redovi čekaju čitanje, a tablica se ne lažira nulama", async () => {
    stub(() => new Response(null));
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    await mount();
    await submit("fakultet-a");
    expect(text()).toContain("Učitavanje");
    expect(text()).not.toMatch(/\b0 od\b/);
    await audit();
  });
});

const lastRequestedMonth = monthOf("/x?month=" + new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", timeZone: "Europe/Zagreb" }).format(new Date()).slice(0, 7))!;
