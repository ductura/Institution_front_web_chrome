// @vitest-environment jsdom
// WEB-USTANOVA-ZNAK: "Znak ustanove" as it runs in the browser, over a stubbed fetch with invented answers, with axe
// (WCAG A and AA; jsdom has no layout, so colour contrast is left to the browser spec) in each state.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { INSTITUTION_BRANDING, PAGES, type Page } from "../../../routes";
import type { ShellRole } from "../../../../../../src/components/index.ts";
import { HostContext } from "../../context";
import InstitutionBrandingPage from "./InstitutionBrandingPage";
import { institutionBrandingMessages as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const HASH = "1913547d874960333601292df4fd16f70b82fa6067764e6cacaa823c4beb3817";
const withLogo = {
  shortLabel: "DEMO", universityNameHr: "Ogledno sveučilište", universityNameEn: "Invented University",
  logo: { url: `/api/v1/institution/branding/logo/${HASH}`, mediaType: "image/png", width: 1, height: 1, sha256: HASH, bytes: 70 },
  sourceUrl: "https://primjer.invalid/znak.png", permissionNote: "Ogledna napomena o dopuštenju.", updatedAt: "2026-12-03T09:30:00.000Z",
};
const none = { shortLabel: null, universityNameHr: null, universityNameEn: null, logo: null, sourceUrl: null, permissionNote: null, updatedAt: null };

let root: Root | null = null;
let host: HTMLElement | null = null;
const calls: { method: string; body: unknown }[] = [];
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const text = () => host!.textContent ?? "";
const preview = () => [...host!.querySelectorAll("h2")].find((h) => h.textContent === t.previewTitle)!.parentElement!.textContent ?? "";
const status = () => host!.querySelector('[role="status"][aria-live="polite"]')!;
const alert = () => host!.querySelector('p[role="alert"]')!;

function stub(read: () => Response, put: () => Response | Promise<Response> = () => Response.json(withLogo)) {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const method = input instanceof Request ? input.method : init?.method ?? "GET";
    const body = input instanceof Request ? await input.clone().text() : init?.body;
    calls.push({ method, body: typeof body === "string" && body !== "" ? JSON.parse(body) : undefined });
    return method === "PUT" ? put() : read();
  });
}

async function mount(role: ShellRole | null = "admin") {
  const page = PAGES.find((p) => p.path === INSTITUTION_BRANDING) as Page;
  const wrapper = document.createElement("main");
  wrapper.setAttribute("lang", "hr");
  host = document.createElement("div");
  wrapper.append(host);
  document.body.append(wrapper);
  root = createRoot(host);
  await act(async () => {
    root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role, institution: null } }, createElement(InstitutionBrandingPage)));
  });
  await settle();
}

async function violations() {
  const result = await axe.run(host!.parentElement!, { runOnly: { type: "tag", values: TAGS }, rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
  return result.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.target.join(" ")).slice(0, 3) }));
}

const pngBytes = (() => {
  const bytes = new Uint8Array(40);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(bytes.buffer).setUint32(16, 120);
  new DataView(bytes.buffer).setUint32(20, 40);
  return bytes;
})();
const chooseFile = async (file: { name: string; type: string; size: number; arrayBuffer: () => Promise<ArrayBuffer> }) => {
  const input = host!.querySelector('input[type="file"]') as HTMLInputElement;
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
  await settle();
};
const pngFile = () => ({ name: "znak.png", type: "image/png", size: pngBytes.length, arrayBuffer: async () => pngBytes.buffer.slice(0) as ArrayBuffer });
const type = async (label: string, value: string) => {
  const field = [...host!.querySelectorAll("label")].find((l) => l.textContent === label);
  const el = host!.querySelector(`#${CSS.escape(field!.htmlFor)}`) as HTMLInputElement | HTMLTextAreaElement;
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const submit = async () => {
  await act(async () => { (host!.querySelector('button[type="submit"]') as HTMLButtonElement).click(); });
  await settle();
};

afterEach(() => {
  act(() => root?.unmount());
  host?.parentElement?.remove();
  root = null; host = null; calls.length = 0;
  vi.unstubAllGlobals();
});

describe("Znak ustanove", () => {
  it("pokazuje spremljeni znak i podatke, axe čist", async () => {
    stub(() => Response.json(withLogo));
    await mount();
    expect(host!.querySelector("h1")?.textContent).toBe(t.title);
    expect(host!.querySelector("img")?.getAttribute("src")).toBe(withLogo.logo.url);
    expect((host!.querySelector("input[maxlength='6']") as HTMLInputElement).value).toBe("DEMO");
    expect(text()).toContain(t.previewSaved);
    expect(await violations()).toEqual([]);
  });

  it("DIZ-POPR-ZNAK: znak čija adresa ne odgovara sažetku se ne crta kao slika, nego se pokazuje mirna poruka", async () => {
    stub(() => Response.json({ ...withLogo, logo: { ...withLogo.logo, url: `/api/v1/institution/branding/logo/${"a".repeat(64)}` } }));
    await mount();
    expect(host!.querySelector("img")).toBeNull();
    expect(text()).toContain(t.previewLogoBroken);
    expect(await violations()).toEqual([]);
  });

  it("DIZ-POPR-ZNAK: slika koja se ne učita zamjenjuje se mirnom porukom", async () => {
    stub(() => Response.json(withLogo));
    await mount();
    const img = host!.querySelector("img")!;
    await act(async () => { img.dispatchEvent(new Event("error")); });
    expect(host!.querySelector("img")).toBeNull();
    expect(text()).toContain(t.previewLogoBroken);
  });

  it("ustanova bez znaka: neutralni pregled i prazan obrazac, axe čist", async () => {
    stub(() => Response.json(none));
    await mount();
    expect(text()).toContain(t.previewNone);
    expect(host!.querySelector("img")).toBeNull();
    expect(await violations()).toEqual([]);
  });

  it("samo pregled za račun koji nije administrator: bez prijenosa i bez spremanja, axe čist", async () => {
    stub(() => Response.json(withLogo));
    await mount(null);
    expect(text()).toContain(t.readOnly);
    expect(host!.querySelector('input[type="file"]')).toBeNull();
    expect(host!.querySelector('button[type="submit"]')).toBeNull();
    expect(await violations()).toEqual([]);
  });

  it.each([["odbijeno", 403, t.denied], ["nedostupno", 503, t.unavailable]])("čitanje %s je poruka, ne prazan obrazac (axe čist)", async (_n, code, message) => {
    stub(() => Response.json({ error: "x" }, { status: code }));
    await mount();
    expect(text()).toContain(message);
    expect(host!.querySelector("form")).toBeNull();
    expect(await violations()).toEqual([]);
  });

  it("prijenos prevelike ili pogrešne datoteke javlja razlog kroz aria-live i ne šalje ništa", async () => {
    stub(() => Response.json(none));
    await mount();
    expect(status().textContent).toBe("");
    await chooseFile({ name: "veliko.png", type: "image/png", size: 262_145, arrayBuffer: async () => new ArrayBuffer(0) });
    expect(alert().textContent).toBe(t.upload.size);
    expect(host!.querySelector('input[type="file"]')?.getAttribute("aria-invalid")).toBe("true");
    expect(await violations()).toEqual([]);
    await chooseFile({ name: "znak.svg", type: "image/svg+xml", size: 100, arrayBuffer: async () => new ArrayBuffer(100) });
    expect(alert().textContent).toBe(t.upload.type);
    expect(calls.filter((c) => c.method === "PUT")).toEqual([]);
  });

  it("ispravna slika, napomena i spremanje: PUT nosi sliku, ishod se javlja kroz aria-live, axe čist", async () => {
    stub(() => Response.json(none), () => Response.json(withLogo));
    await mount();
    await type(t.label, "DEMO");
    await chooseFile(pngFile());
    expect(text()).toContain("znak.png");
    expect(text()).toContain("120 × 40 px");
    expect(text()).toContain(t.previewPending);
    await submit();
    // The picture is without a note of permission: refused before any request, and said so.
    expect(alert().textContent).toBe(t.problems.permissionNeeded);
    expect(calls.filter((c) => c.method === "PUT")).toEqual([]);
    await type(t.permission, "Ogledna napomena o dopuštenju.");
    await submit();
    const put = calls.filter((c) => c.method === "PUT");
    expect(put).toHaveLength(1);
    expect(put[0]!.body).toMatchObject({ shortLabel: "DEMO", logoMediaType: "image/png", permissionNote: "Ogledna napomena o dopuštenju.", universityNameHr: null });
    expect(Buffer.from((put[0]!.body as { logoBase64: string }).logoBase64, "base64").equals(Buffer.from(pngBytes))).toBe(true);
    expect(status().textContent).toBe(t.outcome.saved);
    expect(host!.querySelector("img")?.getAttribute("src")).toBe(withLogo.logo.url);
    expect(await violations()).toEqual([]);
  });

  it.each([["denied", 403], ["signedOut", 401], ["invalid", 422], ["unavailable", 503]] as const)("odbijeno spremanje (%s) javlja ishod i ne tvrdi da je spremljeno", async (outcome, code) => {
    stub(() => Response.json(none), () => Response.json({ error: "x" }, { status: code }));
    await mount();
    await type(t.label, "DEMO");
    await submit();
    expect(alert().textContent).toBe(t.outcome[outcome]);
    expect(status().textContent).toBe("");
    expect(await violations()).toEqual([]);
  });

  it("nepoznat ishod spremanja ne tvrdi da znak nije spremljen, a unos ostaje", async () => {
    stub(() => Response.json(none), () => Response.json({ error: "unavailable" }, { status: 503 }));
    await mount();
    await type(t.label, "DEMO");
    await submit();
    expect(alert().textContent).toContain("Nije potvrđeno je li znak spremljen");
    expect(alert().textContent).not.toContain("nije spremljen");
    expect(status().textContent).toBe("");
    expect([...host!.querySelectorAll("input")].some((input) => input.value === "DEMO")).toBe(true);
  });

  it("prazna ili predugačka oznaka i adresa izvora bez https se ne šalju", async () => {
    stub(() => Response.json(none));
    await mount();
    await submit();
    expect(alert().textContent).toBe(t.problems.labelEmpty);
    await type(t.label, "ERF");
    await type(t.sourceUrl, "http://primjer.invalid/znak.png");
    await submit();
    expect(alert().textContent).toBe(t.problems.sourceUrl);
    expect(calls.filter((c) => c.method === "PUT")).toEqual([]);
    expect(await violations()).toEqual([]);
  });

  it("OP-EKRAN-ZNAK: pregled prati obrazac dok se piše i ne šalje ništa, axe čist", async () => {
    stub(() => Response.json(none));
    await mount();
    expect(preview()).toContain(t.previewNone);
    expect(preview()).toContain(t.previewNoName);
    await type(t.label, "ERF");
    await type(t.nameHr, "Probno sveučilište");
    await type(t.nameEn, "Sample University");
    expect(preview()).toContain("ERF");
    expect(preview()).toContain("Probno sveučilište");
    expect(host!.querySelector('dd [lang="en"]')?.textContent).toBe("Sample University");
    expect(preview()).toContain(t.previewUnsaved);
    expect(preview()).not.toContain(t.previewNone);
    expect(calls.filter((c) => c.method !== "GET")).toEqual([]);
    expect(await violations()).toEqual([]);
  });

  it("OP-EKRAN-ZNAK: označeno uklanjanje odmah miče spremljenu sliku iz pregleda, a odznačeno je vraća", async () => {
    stub(() => Response.json(withLogo));
    await mount();
    const box = host!.querySelector('input[type="checkbox"]') as HTMLInputElement;
    await act(async () => { box.click(); });
    expect(host!.querySelector("img")).toBeNull();
    expect(preview()).toContain(t.previewRemoving);
    expect(preview()).toContain("DEMO");
    await act(async () => { box.click(); });
    expect(host!.querySelector("img")?.getAttribute("src")).toBe(withLogo.logo.url);
    expect(preview()).toContain(t.previewSaved);
  });

  it("OP-EKRAN-ZNAK: nakon spremanja polja i pregled pokazuju ono što drži poslužitelj", async () => {
    stub(() => Response.json(none), () => Response.json({ ...none, shortLabel: "ERF", universityNameHr: "Ogledno sveučilište" }));
    await mount();
    await type(t.label, "  ERF  ");
    await type(t.nameHr, "  Ogledno sveučilište ");
    await submit();
    expect((host!.querySelector("input[maxlength='6']") as HTMLInputElement).value).toBe("ERF");
    expect(preview()).toContain(t.previewSaved);
    expect(preview()).not.toContain(t.previewUnsaved);
  });

  it("spremljena slika se ne može tiho izgubiti: uz nju se traži nova slika ili izričito spremanje bez nje", async () => {
    stub(() => Response.json(withLogo), () => Response.json(none));
    await mount();
    await submit();
    expect(alert().textContent).toBe(t.problems.keepLogo);
    expect(calls.filter((c) => c.method === "PUT")).toEqual([]);
    await act(async () => { (host!.querySelector('input[type="checkbox"]') as HTMLInputElement).click(); });
    await submit();
    expect(calls.filter((c) => c.method === "PUT")[0]!.body).toMatchObject({ logoMediaType: null, logoBase64: null });
    expect(status().textContent).toBe(t.outcome.saved);
  });

  it("slika odabrana dok spremanje traje ostaje odabrana i nakon uspjeha", async () => {
    let answer!: (response: Response) => void;
    const held = new Promise<Response>((done) => { answer = done; });
    stub(() => Response.json(none), () => held);
    await mount();
    await type(t.label, "DEMO");
    await type(t.permission, "Ogledna napomena o dopuštenju.");
    await chooseFile(pngFile());
    await submit();
    await chooseFile({ ...pngFile(), name: "noviji.png" });
    await act(async () => { answer(Response.json(withLogo)); });
    await settle();
    expect(status().textContent).toBe(t.outcome.saved);
    // The form's own line, not the file field's: the field names the last file whether or not the form still holds it.
    expect(text()).toContain("Odabrano: noviji.png");
    await submit();
    expect(calls.filter((c) => c.method === "PUT").at(-1)!.body).toMatchObject({ logoMediaType: "image/png" });
  });
});
