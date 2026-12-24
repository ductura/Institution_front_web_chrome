// @vitest-environment jsdom
// NF-7 OA-2, OA-9, OA-5 as they run in the browser: react-dom/client over a stubbed fetch with invented answers.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PAGES, type Page } from "../../../routes";
import { HostContext } from "../../context";
import MyRightsPage from "../../public/my-rights/MyRightsPage";
import { myRightsMessages } from "../../public/my-rights/messages.hr";
import FacultySettingsRoute from "./routes";
import { facultySettingsMessages as t } from "./messages.hr";

// The date formatters read the person's region from the personal settings; no answer from the server here, so the
// defaults hold and the stubbed fetch below only sees the calls of the page itself.
vi.mock("../../settings/personal/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../settings/personal/store")>();
  const store = original.createPersonalStore({ read: async () => ({ kind: "unavailable" }), save: async () => ({ kind: "failed" }) }, null, null);
  return { ...original, personalStore: () => store };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const rules = { rules: [{ workType: "essay", versions: [{ versionNo: 1, aiPolicy: "partially_allowed", aiPurposes: ["formatting"], evidenceProfile: "basic", importAllowed: false, origin: "administrator", publishedAt: "2026-10-01T10:00:00.000Z" }] }] };
const thresholds = { thresholds: [{ origin: "imported_file", thresholdPercent: 20, strictness: "soft" }] };
const thesisForms = { forms: [
  { code: "izjava-mentora", version: 2, title: "Izjava mentora", workTypes: ["bachelor_thesis", "master_thesis"], active: true, publishedAt: "2026-10-02T10:00:00.000Z" },
  { code: "stari-obrazac", version: 1, title: "Stari obrazac", workTypes: ["doctoral_thesis"], active: false, publishedAt: "2026-09-02T10:00:00.000Z" },
] };
const thesisSettings = { mentorConsentRequired: true, changedAt: "2026-10-03T10:00:00.000Z" };
const retention = { classes: [{ key: "sessions", label: "retention.sessions", retentionDays: null, mode: "dry-run", candidates: null, lastRunAt: null }] };

function stub(answers: Record<string, () => Response>) {
  const urls: string[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    urls.push(url);
    const key = Object.keys(answers).find((k) => url.includes(k));
    return key === undefined ? new Response("{}", { status: 404 }) : answers[key]!();
  });
  return urls;
}

async function mount(path: string, view: "settings" | "assistant") {
  const page = PAGES.find((p) => p.path === path) as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role: "admin", institution: null } }, createElement(FacultySettingsRoute, { view })));
  });
  await settle();
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null; host = null;
  vi.unstubAllGlobals();
});
const text = () => host!.textContent ?? "";

describe("Postavke fakulteta (OA-2)", () => {
  it("pokazuje tri kartice s poveznicama, rok koji čeka odluku i obrasce kao nedostupne; samo čita (GET)", async () => {
    const urls = stub({
      "/institution/faculty-rules": () => Response.json(rules),
      "/institution/origin-thresholds-v2": () => Response.json(thresholds),
      "/institution/retention": () => Response.json(retention),
      "/institution/thesis-forms": () => Response.json(thesisForms),
      "/institution/thesis-settings": () => Response.json(thesisSettings),
      // WEB-ROK-V2: the exam periods card reads its list (GET), outside the path of this task's own test lane.
      "/institution/faculty-exam-terms-v2": () => Response.json({ terms: [] }),
      // NF-A-PRIJEDLOZI-ROKOVA-WEB: the proposals card reads its list (GET) too.
      "/institution/faculty-exam-term-proposals": () => Response.json({ proposals: [] }),
      // D-338: the rhythm switch per faculty reads its rows (GET) too.
      "/institution/admin/input-rhythm": () => Response.json({ units: [] }),
    });
    await mount("/ustanova/postavke-fakulteta", "settings");
    expect(host!.querySelector("h1")?.textContent).toBe(t.title);
    expect(text()).toContain(t.rules.count(1, 7));
    expect(text()).toContain(t.thresholds.count(1, 5));
    expect(text()).toContain(t.retention.awaiting);
    expect(text()).toContain(t.forms.count(1, 2));
    expect(text()).toContain("Izjava mentora (izjava-mentora)");
    expect(text()).toContain(t.forms.workTypes.doctoral_thesis);
    expect(text()).toContain(t.thesisSettings.consentOn);
    const links = [...host!.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    expect(links).toEqual(expect.arrayContaining(["/aplikacija/ustanova/pravila-fakulteta", "/aplikacija/ustanova/pragovi-podrijetla", "/aplikacija/ustanova/cuvanje-podataka"]));
    expect(urls.length).toBe(8);
    expect(text()).toContain("Prijedlozi ispitnih rokova");
  });
  it("U-04: kartica „Čuvanje podataka” ne ponavlja naslov ispod sebe", async () => {
    stub({
      "/institution/faculty-rules": () => Response.json(rules),
      "/institution/origin-thresholds-v2": () => Response.json(thresholds),
      "/institution/retention": () => Response.json(retention),
      "/institution/thesis-forms": () => Response.json(thesisForms),
      "/institution/thesis-settings": () => Response.json(thesisSettings),
    });
    await mount("/ustanova/postavke-fakulteta", "settings");
    expect(text().split(t.retention.title)).toHaveLength(2);
    expect(host!.querySelectorAll("dt")).toHaveLength(0);
  });
  it("obrasci i postavka završnih radova: prazan popis i isključen prekidač se razlikuju od greške, krivi oblik je nedostupan", async () => {
    stub({
      "/institution/faculty-rules": () => Response.json(rules),
      "/institution/origin-thresholds-v2": () => Response.json(thresholds),
      "/institution/retention": () => Response.json(retention),
      "/institution/thesis-forms": () => Response.json({ forms: [{ code: "x", title: 1 }] }),
      "/institution/thesis-settings": () => Response.json({ mentorConsentRequired: false, changedAt: null }),
    });
    await mount("/ustanova/postavke-fakulteta", "settings");
    expect(text()).not.toContain(t.forms.none);
    expect(text()).toContain(t.unavailable);
    expect(text()).toContain(t.thesisSettings.consentOff);
    expect(text()).toContain(t.thesisSettings.neverChanged);
  });
  it("403 na postavci završnih radova pokazuje poruku o pravu, ne isključen prekidač", async () => {
    stub({
      "/institution/faculty-rules": () => Response.json(rules),
      "/institution/origin-thresholds-v2": () => Response.json(thresholds),
      "/institution/retention": () => Response.json(retention),
      "/institution/thesis-forms": () => Response.json({ forms: [] }),
      "/institution/thesis-settings": () => Response.json({ error: "forbidden", code: "forbidden", messageKey: "errors.forbidden", status: 403 }, { status: 403 }),
    });
    await mount("/ustanova/postavke-fakulteta", "settings");
    expect(text()).toContain(t.forms.none);
    expect(text()).toContain(t.denied);
    expect(text()).not.toContain(t.thesisSettings.consentOff);
  });
  it("kad jedna kartica ne uspije, ostale se vide, a ona nudi ponovni pokušaj", async () => {
    stub({
      "/institution/faculty-rules": () => Response.json(rules),
      "/institution/origin-thresholds-v2": () => Response.json({ error: "unavailable", code: "unavailable", messageKey: "errors.unavailable", status: 503 }, { status: 503 }),
      "/institution/retention": () => Response.json(retention),
      "/institution/thesis-forms": () => Response.json({ forms: [] }),
      "/institution/thesis-settings": () => Response.json(thesisSettings),
    });
    await mount("/ustanova/postavke-fakulteta", "settings");
    expect(text()).toContain(t.rules.count(1, 7));
    expect(text()).toContain(t.unavailable);
    expect([...host!.querySelectorAll("button")].some((b) => b.textContent === t.retry)).toBe(true);
  });
});

describe("Postavka završnih radova: spremanje (OA-2)", () => {
  const base = {
    "/institution/faculty-rules": () => Response.json(rules),
    "/institution/origin-thresholds-v2": () => Response.json(thresholds),
    "/institution/retention": () => Response.json(retention),
    "/institution/thesis-forms": () => Response.json({ forms: [] }),
  };
  /** Stub that also records the writes (method and body), to prove nothing is sent before the confirmation. */
  function stubWrites(put: () => Response, reread: () => Response = () => Response.json(thesisSettings)) {
    const writes: { method: string; body: string }[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const req = input instanceof Request ? input : new Request(String(input), init);
      const url = req.url;
      if (url.includes("/institution/thesis-settings") && req.method === "PUT") { writes.push({ method: req.method, body: await req.text() }); return put(); }
      if (url.includes("/institution/thesis-settings")) return reread();
      const key = Object.keys(base).find((k) => url.includes(k));
      return key === undefined ? new Response("{}", { status: 404 }) : base[key as keyof typeof base]();
    });
    return writes;
  }
  const button = (label: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent === label) as HTMLButtonElement | undefined;
  const click = async (label: string) => { await act(async () => { button(label)!.click(); }); await settle(); };

  it("ništa se ne šalje dok se ne potvrdi; odustajanje ne mijenja postavku", async () => {
    const writes = stubWrites(() => Response.json({ mentorConsentRequired: false, changedAt: "2026-11-30T10:00:00.000Z" }));
    await mount("/ustanova/postavke-fakulteta", "settings");
    await click(t.thesisSettings.change);
    expect(host!.querySelector("dialog")?.hasAttribute("open")).toBe(true);
    expect(text()).toContain(t.thesisSettings.dialogOff);
    await click(t.thesisSettings.cancel);
    expect(writes).toEqual([]);
    expect(text()).toContain(t.thesisSettings.consentOn);
  });
  it("potvrda šalje suprotnu vrijednost i kaže ishod; prikaz prati odgovor poslužitelja", async () => {
    const writes = stubWrites(() => Response.json({ mentorConsentRequired: false, changedAt: "2026-11-30T10:00:00.000Z" }));
    await mount("/ustanova/postavke-fakulteta", "settings");
    await click(t.thesisSettings.change);
    await click(t.thesisSettings.confirmOff);
    expect(writes).toHaveLength(1);
    expect(JSON.parse(writes[0]!.body)).toEqual({ mentorConsentRequired: false });
    expect(text()).toContain(t.thesisSettings.savedOff);
    expect(text()).toContain(t.thesisSettings.consentOff);
    expect(host!.querySelector("dialog[open]")).toBeNull();
  });
  it("neuspjeh se kaže izričito i ne mijenja prikazanu postavku; 403 se razlikuje od greške", async () => {
    stubWrites(() => Response.json({ error: "unavailable", code: "unavailable", messageKey: "errors.unavailable", status: 503 }, { status: 503 }));
    await mount("/ustanova/postavke-fakulteta", "settings");
    await click(t.thesisSettings.change);
    await click(t.thesisSettings.confirmOff);
    expect(text()).toContain(t.thesisSettings.failed);
    expect(text()).not.toContain(t.thesisSettings.savedOff);
    expect(text()).toContain(t.thesisSettings.consentOn);
    act(() => root?.unmount()); host?.remove(); root = null; host = null;
    vi.unstubAllGlobals();
    stubWrites(() => Response.json({ error: "forbidden", code: "forbidden", messageKey: "errors.forbidden", status: 403 }, { status: 403 }));
    await mount("/ustanova/postavke-fakulteta", "settings");
    await click(t.thesisSettings.change);
    await click(t.thesisSettings.confirmOff);
    expect(text()).toContain(t.denied);
    expect(text()).not.toContain(t.thesisSettings.savedOff);
  });
  it("izgubljen odgovor: stanje se ponovno čita; primijenjena promjena se kaže kao spremljena, a nepotvrdivo kao nepotvrđeno", async () => {
    let reads = 0;
    stubWrites(() => Response.json({}, { status: 503 }), () => (reads++ === 0 ? Response.json(thesisSettings) : Response.json({ mentorConsentRequired: false, changedAt: "2026-11-30T10:00:00.000Z" })));
    await mount("/ustanova/postavke-fakulteta", "settings");
    await click(t.thesisSettings.change);
    await click(t.thesisSettings.confirmOff);
    expect(text()).toContain(t.thesisSettings.savedOff);
    expect(text()).toContain(t.thesisSettings.consentOff);
    act(() => root?.unmount()); host?.remove(); root = null; host = null;
    vi.unstubAllGlobals();
    let n = 0;
    stubWrites(() => Response.json({}, { status: 503 }), () => (n++ === 0 ? Response.json(thesisSettings) : Response.json({}, { status: 503 })));
    await mount("/ustanova/postavke-fakulteta", "settings");
    await click(t.thesisSettings.change);
    await click(t.thesisSettings.confirmOff);
    expect(text()).toContain(t.thesisSettings.unconfirmed);
    expect(text()).not.toContain(t.thesisSettings.failed);
  });
  it("dok traje kontrolno čitanje, spremanje ostaje zaključano: nema drugog PUT-a ni zatvaranja dijaloga", async () => {
    let release!: (r: Response) => void;
    let reads = 0;
    const writes = stubWrites(() => Response.json({}, { status: 503 }), () => (reads++ === 0 ? Response.json(thesisSettings) : new Promise<Response>((done) => { release = done; }) as unknown as Response));
    await mount("/ustanova/postavke-fakulteta", "settings");
    await click(t.thesisSettings.change);
    await click(t.thesisSettings.confirmOff);
    expect(writes).toHaveLength(1);
    expect(text()).toContain(t.thesisSettings.saving);
    await click(t.thesisSettings.saving);
    await click(t.thesisSettings.cancel);
    expect(writes).toHaveLength(1);
    expect(host!.querySelector("dialog")?.hasAttribute("open")).toBe(true);
    await act(async () => { release(Response.json({ mentorConsentRequired: false, changedAt: "2026-11-30T10:00:00.000Z" })); });
    await settle();
    expect(writes).toHaveLength(1);
    expect(text()).toContain(t.thesisSettings.savedOff);
    expect(host!.querySelector("dialog[open]")).toBeNull();
  });
  it("odgovor krivog oblika na spremanje nije „spremljeno”", async () => {
    stubWrites(() => Response.json({ mentorConsentRequired: "da" }));
    await mount("/ustanova/postavke-fakulteta", "settings");
    await click(t.thesisSettings.change);
    await click(t.thesisSettings.confirmOff);
    expect(text()).toContain(t.thesisSettings.failed);
    expect(text()).not.toContain(t.thesisSettings.savedOff);
  });
});

const setting = (assistant: boolean) => ({ assistant, transcription: false, tools: false, settingVersion: 3, changeable: false });

describe("Asistent na fakultetu (OA-9, OPE-09)", () => {
  it("čita prekidač s poslužitelja: uključen se prikazuje kao uključen, bez imenovanja pružatelja", async () => {
    const urls = stub({ "/institution/faculty-rules": () => Response.json(rules), "/institution/assistant-setting": () => Response.json(setting(true)) });
    await mount("/ustanova/postavke-fakulteta/asistent", "assistant");
    expect(urls.some((u) => u.includes("/institution/assistant-setting"))).toBe(true);
    expect(text()).toContain(t.assistant.on);
    expect(text()).not.toContain(t.assistant.off);
    expect(text()).toContain(t.assistant.studentSees);
    expect(host!.querySelectorAll("tbody tr").length).toBe(7);
    expect(text()).toContain("Djelomično dopuštena");
    expect(text()).toContain(t.assistant.noRule);
    expect(host!.querySelectorAll("input, select, textarea").length).toBe(0);
  });
  it("isključen prekidač se prikazuje kao isključen", async () => {
    stub({ "/institution/faculty-rules": () => Response.json(rules), "/institution/assistant-setting": () => Response.json(setting(false)) });
    await mount("/ustanova/postavke-fakulteta/asistent", "assistant");
    expect(text()).toContain(t.assistant.off);
    expect(text()).not.toContain(t.assistant.on);
  });
  it("kad prekidač nije čitljiv, ne tvrdi da je isključen i nudi ponovni pokušaj; pravila se i dalje vide", async () => {
    stub({ "/institution/faculty-rules": () => Response.json(rules), "/institution/assistant-setting": () => Response.json({}, { status: 503 }) });
    await mount("/ustanova/postavke-fakulteta/asistent", "assistant");
    expect(text()).not.toContain(t.assistant.off);
    expect(text()).not.toContain(t.assistant.on);
    expect(text()).toContain(t.assistant.unread);
    expect(host!.querySelectorAll("tbody tr").length).toBe(7);
    expect([...host!.querySelectorAll("button")].some((b) => b.textContent === t.retry)).toBe(true);
  });
  it("odgovor izvan ugovora (kriv oblik) nije čitljiv, a 403 se kaže kao uskraćen pristup", async () => {
    stub({ "/institution/faculty-rules": () => Response.json(rules), "/institution/assistant-setting": () => Response.json({ assistant: "da" }) });
    await mount("/ustanova/postavke-fakulteta/asistent", "assistant");
    expect(text()).not.toContain(t.assistant.off);
    expect(text()).toContain(t.assistant.unread);
    act(() => root?.unmount()); host?.remove(); root = null; host = null;
    stub({ "/institution/faculty-rules": () => Response.json(rules), "/institution/assistant-setting": () => Response.json({ error: "forbidden", code: "forbidden", messageKey: "errors.forbidden", status: 403 }, { status: 403 }) });
    await mount("/ustanova/postavke-fakulteta/asistent", "assistant");
    expect(text()).toContain(t.denied);
    expect(text()).not.toContain(t.assistant.off);
  });
  it("kad pravila nisu dostupna, prekidač se i dalje čita i nudi se ponovni pokušaj", async () => {
    stub({ "/institution/faculty-rules": () => Response.json({}, { status: 503 }), "/institution/assistant-setting": () => Response.json(setting(false)) });
    await mount("/ustanova/postavke-fakulteta/asistent", "assistant");
    expect(text()).toContain(t.assistant.off);
    expect(text()).toContain(t.unavailable);
  });
});

describe("Moja prava (OA-5)", () => {
  it("je statična: naslov, četiri odjeljka i napomena o pravnom pregledu, bez mreže", async () => {
    const urls = stub({});
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root!.render(createElement(MyRightsPage)); });
    expect(host.querySelector("h1")?.textContent).toBe(myRightsMessages.title);
    expect(host.querySelectorAll("h2").length).toBe(4);
    expect(text()).toContain(myRightsMessages.pendingReview);
    expect(urls).toEqual([]);
  });
});
