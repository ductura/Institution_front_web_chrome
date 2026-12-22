// @vitest-environment jsdom
// OPE-R08 as it runs in the browser: the real page over a stubbed fetch with invented answers.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HostContext, type HostValue } from "../../context";
import ConfigPage from "./ConfigPage";
import { configMessages as t } from "./messages.config.hr";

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
const v1 = { version: 1, effectiveFrom: "2026-10-01T10:00:00.000Z", rules: { citationStyle: "fpzg", workLanguages: ["hr"], defaultWorkLanguage: "hr" } };
const v2 = { version: 2, effectiveFrom: "2026-11-01T10:00:00.000Z", rules: { citationStyle: "fpzg", workLanguages: ["hr", "en"], defaultWorkLanguage: "hr" } };

function stub(get: () => Response, post?: () => Response | Promise<Response>) {
  const calls: { url: string; method: string }[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : null;
    const url = String(request?.url ?? input);
    const method = request?.method ?? init?.method ?? "GET";
    calls.push({ url, method });
    return method === "POST" && post !== undefined ? post() : get();
  });
  return calls;
}
async function mount() {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija" } as HostValue }, createElement(ConfigPage))); });
  await settle();
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; vi.unstubAllGlobals(); });
const text = () => host!.textContent ?? "";
const click = async (label: string) => {
  const button = [...host!.querySelectorAll("button")].find((b) => b.textContent === label);
  expect(button, label).toBeDefined();
  await act(async () => { button!.click(); });
  await settle();
};

/** The controls the person could still change: a field inside a disabled fieldset is locked too. */
const open = () => [...host!.querySelectorAll<HTMLElement>("input, select, textarea")].filter((el) => !el.matches(":disabled, fieldset:disabled *"));

describe("Postavke ustanove (OPE-R08)", () => {
  it("pokazuje verziju na snazi i povijest", async () => {
    const calls = stub(() => Response.json({ current: v2, versions: [v1, v2] }));
    await mount();
    expect(text()).toContain(t.currentHeading);
    expect(text()).toContain("hrvatski, engleski");
    expect(text()).toContain(t.historyHeading);
    expect(calls.map((c) => c.method)).toEqual(["GET"]);
  });
  it("U-06: verzija, datum i oznaka „samo za čitanje” su zasebni elementi, bez zareza među njima", async () => {
    stub(() => Response.json({ current: v2, versions: [v1, v2] }));
    await mount();
    const meta = [...host!.querySelectorAll("p")].find((p) => p.textContent?.includes(t.readOnlyVersion));
    expect(meta).toBeDefined();
    const facts = [...meta!.children].map((c) => c.textContent);
    expect(facts).toHaveLength(3);
    expect(facts[0]).toBe(t.version.replace("{n}", "2"));
    expect(facts[1]).toMatch(/^na snazi od /);
    expect(facts[2]).toBe(t.readOnlyVersion);
    expect(meta!.textContent).not.toContain(",");
    expect(meta!.textContent).not.toContain("·");
  });
  it("stil citiranja vodi na zadane postavke fakulteta i ne prikazuje stalnu vrijednost iz verzije", async () => {
    stub(() => Response.json({ current: v2, versions: [v1, v2] }));
    await mount();
    const link = [...host!.querySelectorAll("a")].find((a) => a.textContent?.includes(t.citationStyleLink));
    expect(link?.getAttribute("href")).toMatch(/\/ustanova\/postavke-fakulteta\/zadane-vrijednosti$/);
    expect(text()).not.toContain("FPZG");
  });
  it("greška poslužitelja nije prazno stanje", async () => {
    stub(() => Response.json({ error: "unavailable", code: "unavailable", messageKey: "errors.unavailable", status: 503 }, { status: 503 }));
    await mount();
    expect(text()).toContain(t.unavailable);
    expect(text()).not.toContain(t.noVersion);
  });
  it("403 pokazuje da stranicu vidi samo administrator", async () => {
    stub(() => Response.json({ error: "forbidden", code: "forbidden", messageKey: "errors.forbidden", status: 403 }, { status: 403 }));
    await mount();
    expect(text()).toContain(t.denied);
  });
  it("bez verzije: prvu objavu treba pregledati razliku, pa objava šalje expectedVersion 0", async () => {
    const calls = stub(() => Response.json({ current: null, versions: [] }), () => Response.json(v1, { status: 201 }));
    await mount();
    expect(text()).toContain(t.noVersion);
    await click(t.review);
    expect(text()).toContain(t.diffHeadingFirst);
    await click(t.publish);
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(1);
    expect(text()).toContain(t.published.replace("{n}", "1"));
  });
  it("nepromijenjen obrazac ne nudi objavu", async () => {
    const calls = stub(() => Response.json({ current: v2, versions: [v1, v2] }));
    await mount();
    await click(t.review);
    expect(text()).toContain(t.diffNone);
    expect([...host!.querySelectorAll("button")].some((b) => b.textContent === t.publish)).toBe(false);
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });
  it("409 pokazuje obavijest o novijoj verziji", async () => {
    stub(() => Response.json({ current: v1, versions: [v1] }), () => Response.json({ error: "conflict", code: "conflict", messageKey: "errors.conflict", status: 409 }, { status: 409 }));
    await mount();
    const checkbox = [...host!.querySelectorAll<HTMLInputElement>("input[type=checkbox]")].find((i) => i.parentElement?.textContent?.includes("engleski") || i.labels?.[0]?.textContent === "engleski")!;
    await act(async () => { checkbox.click(); });
    await click(t.review);
    await click(t.publish);
    expect(text()).toContain(t.stale);
  });

  const english = () => host!.querySelectorAll<HTMLInputElement>("input[type=checkbox]")[1]!;
  const publishEnglish = async () => {
    await act(async () => { english().click(); });
    await click(t.review);
    await click(t.publish);
  };
  const conflict = () => Response.json({ error: "conflict", code: "conflict", messageKey: "errors.conflict", status: 409 }, { status: 409 });

  it("409 čuva unos i ponovno pregledana objava šalje novu očekivanu verziju", async () => {
    let gets = 0;
    const v3 = { ...v1, version: 3 };
    stub(() => Response.json(++gets === 1 ? { current: v1, versions: [v1] } : { current: v3, versions: [v1, v3] }), conflict);
    await mount();
    await publishEnglish();
    expect(document.activeElement?.getAttribute("role")).toBe("alert");
    expect(document.activeElement?.textContent).toBe(t.stale);
    expect(english().checked).toBe(true);
    expect(text()).toContain("Verzija 3");
    // The version in force moved, so the difference has to be reviewed again.
    expect([...host!.querySelectorAll("button")].some((b) => b.textContent === t.publish)).toBe(false);
  });

  it("objavljeno, čitanje padne, novi unos dobije 409: novi unos ostaje", async () => {
    let gets = 0;
    let posts = 0;
    stub(
      () => (++gets === 2 ? new Response("{}", { status: 503 }) : Response.json(gets === 1 ? { current: v1, versions: [v1] } : { current: v2, versions: [v1, v2] })),
      () => (++posts === 1 ? Response.json(v2, { status: 201 }) : conflict()),
    );
    await mount();
    await publishEnglish();
    expect(document.activeElement?.textContent).toBe("Objavljena je verzija 2.");
    expect(document.activeElement?.getAttribute("role")).toBeNull();
    expect(text()).toContain("Prikaz se nije osvježio");
    const chosen = () => host!.querySelector("select")!;
    await act(async () => { chosen().value = "en"; chosen().dispatchEvent(new Event("change", { bubbles: true })); });
    await click(t.review);
    await click(t.publish);
    expect(document.activeElement?.textContent).toBe(t.stale);
    expect(text()).toContain("Verzija 2");
    expect(chosen().value).toBe("en");
  });

  it.each([
    ["503", () => Response.json({ error: "unavailable" }, { status: 503 })],
    ["izgubljen odgovor", () => { throw new TypeError("network"); }],
  ])("%s ne tvrdi da ništa nije promijenjeno i čuva unos", async (_, answer) => {
    stub(() => Response.json({ current: v1, versions: [v1] }), answer);
    await mount();
    await publishEnglish();
    expect(text()).not.toContain("Ništa nije promijenjeno");
    expect(document.activeElement?.getAttribute("role")).toBe("alert");
    expect(document.activeElement?.textContent).toBe(t.unconfirmed);
    expect(english().checked).toBe(true);
  });

  it("dok objava traje jezici se ne mogu mijenjati, a nakon odbijanja odabir ostaje i opet je otvoren", async () => {
    let answer!: (response: Response) => void;
    const held = new Promise<Response>((done) => { answer = done; });
    stub(() => Response.json({ current: v1, versions: [v1] }), () => held);
    await mount();
    await publishEnglish();
    expect(open()).toEqual([]);
    await act(async () => { answer(Response.json({ error: "forbidden" }, { status: 403 })); });
    await settle();
    expect(open().length).toBeGreaterThan(0);
    expect(english().checked).toBe(true);
  });
});
