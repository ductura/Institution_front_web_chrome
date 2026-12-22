// @vitest-environment jsdom
// "Stanje sustava" as it runs in the browser: react-dom/client over a stubbed fetch with invented answers.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { AccountKind } from "../../../../../../src/client/api.ts";
import { PAGES, SYSTEM_HEALTH, type Page } from "../../../routes";
import { HostContext } from "../../context";
import HealthPage from "./HealthPage";
import { healthMessages as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const health = { status: "ok", state: "ok", apiVersion: "1.154.0", serverVersion: "1.154.0", minClientVersion: "0.1.0" };
const ready = { status: "ready", capabilities: { database: "ok", storage: "ok", signing: "ok", queue: "ok" } };

function stub(healthResponse: () => Response | Promise<Response>, readyResponse: () => Response = () => Response.json(ready)) {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    return url.endsWith("/ready") ? readyResponse() : healthResponse();
  });
}

async function mount(settled = true, role: "admin" | "teacher" | null = null, accounts: readonly AccountKind[] = ["network_engineer"]) {
  const page = PAGES.find((p) => p.path === SYSTEM_HEALTH) as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role, institution: null, accounts } }, createElement(HealthPage)));
  });
  if (settled) await settle();
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null; host = null;
  vi.unstubAllGlobals();
});

/** Every fact the server reports, as a named list of rows. */
const list = () => host!.querySelector(`ul[aria-label="${t.table}"]`);

const audit = async () => {
  const r = await axe.run(host!, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } });
  expect(r.violations.map((v) => v.id)).toEqual([]);
};

describe("Stanje sustava, inačice", () => {
  it("učitavanje: kartica je zauzeta, još nema redaka", async () => {
    stub(() => new Promise<Response>(() => {}));
    await mount(false);
    expect(list()).toBeNull();
    await audit();
  });

  it("očekivani par: redak aplikacije bez upozorenja, axe bez nalaza", async () => {
    stub(() => Response.json(health));
    await mount();
    expect(list()?.textContent).toContain(t.webVersion);
    expect(host!.querySelector(`ul[aria-label="${t.board.summary}"]`)?.querySelectorAll("li").length).toBe(2);
    expect(host!.textContent).not.toContain(t.versionWarnings.clientTooOld);
    await audit();
  });

  it("neočekivani par: upozorenje riječju", async () => {
    stub(() => Response.json({ ...health, minClientVersion: "9.0.0", apiVersion: "2.0.0" }));
    await mount();
    expect(host!.textContent).toContain(t.versionWarnings.clientTooOld);
    expect(host!.textContent).toContain(t.versionWarnings.apiMajorDiffers);
    await audit();
  });

  it("poslužitelj ne javlja inačice: kaže da ne može usporediti, ne tvrdi da je u redu", async () => {
    stub(() => Response.json({ status: "ok", state: "ok" }));
    await mount();
    expect(host!.textContent).toContain(t.versionWarnings.cannotCompare);
  });

  it("odbijeno (403) i greška: poruka s ponovnim pokušajem, ne prazan popis", async () => {
    for (const status of [403, 500]) {
      stub(() => Response.json({ code: "forbidden" }, { status }));
      await mount();
      expect(host!.textContent).toContain(t.unavailable);
      expect(list()).toBeNull();
      expect([...host!.querySelectorAll("button")].some((b) => b.textContent === t.retry)).toBe(true);
      await audit();
      act(() => root?.unmount()); host!.remove();
    }
  });
});

// OP-EKRAN-STANJE: the former topology page is a section here; these replace its checks one for one.
describe("Stanje sustava, sastavnice", () => {
  const parts = () => [...host!.querySelectorAll('[data-e2="health-parts"] > li')];
  const part = (label: string) => parts().find((li) => li.querySelector("p")?.textContent === label)!;

  it("prikazuje svih sedam sastavnica sa stanjem riječju i ovisnostima, prolazi axe", async () => {
    stub(() => Response.json(health), () => Response.json({ status: "ready", capabilities: { database: "ok", storage: "ok", signing: "nedostupno", queue: "nije_konfigurirano" } }));
    await mount();
    expect(parts().length).toBe(7);
    expect(part(t.parts.signing).textContent).toContain("Nedostupno");
    expect(part(t.parts.queue).textContent).toContain("Nije postavljeno");
    expect(part(t.parts.aai).textContent).toContain("Nije provjereno");
    expect(part(t.parts.srv).textContent).toContain(`Ovisi o: ${t.parts.database}`);
    expect(host!.textContent).toContain("1 ne radi");
    expect(host!.textContent).toContain("nije provjereno");
    await audit();
  });

  it("neprovjerene sastavnice: ukupno stanje nikad ne kaže „U redu”, nego brojke", async () => {
    stub(() => Response.json(health));
    await mount();
    expect(host!.textContent).toContain("6 radi");
    expect(host!.textContent).toContain("1 nije provjereno");
    expect(host!.textContent).toContain(t.board.stateUnchecked);
    expect(host!.textContent).not.toContain(`${t.board.overall}U redu`);
    await audit();
  });

  it("neočekivani par: upozorenje ima svoj redak s gumbom Osvježi", async () => {
    stub(() => Response.json({ ...health, minClientVersion: "9.0.0" }));
    await mount();
    expect([...host!.querySelectorAll("button")].some((b) => b.textContent === t.board.refresh)).toBe(true);
  });

  it("kopije se ne mogu učitati: jedan gumb „Osvježi stanje” za cijelu stranicu, bez drugog „Pokušajte ponovno”", async () => {
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.endsWith("/ready")) return Response.json(ready);
      if (url.includes("backup")) return Response.json({}, { status: 500 });
      return Response.json(health);
    });
    await mount();
    const labels = [...host!.querySelectorAll("button")].map((b) => b.textContent);
    expect(host!.textContent).toContain(t.backups.unavailable);
    // OPR-VER-1: the release read fails here too and must not add its own button.
    expect(host!.textContent).toContain(t.release.unavailable);
    expect(labels.filter((l) => l === t.board.recheck)).toHaveLength(1);
    expect(labels.filter((l) => l === t.retry || l === t.backups.retry)).toHaveLength(0);
    await audit();
  });

  it("503 na /ready: upozorenje (role=alert), ukupno „Nije spreman” i baza ne „radi”", async () => {
    stub(() => Response.json(health), () => Response.json({ code: "unavailable" }, { status: 503 }));
    await mount();
    expect(host!.querySelector('[role="alert"]')?.textContent).toContain(t.notReady);
    expect(host!.textContent).toContain(t.board.notReady);
    expect(part(t.parts.database).textContent).not.toContain("Radi");
    await audit();
  });

  it("neuspjelo čitanje nema redaka sastavnica", async () => {
    stub(() => Response.json({}, { status: 500 }));
    await mount();
    expect(parts().length).toBe(0);
  });
});

describe("Stanje sustava, prekidač aplikacije (OPER-PREKIDAC)", () => {
  const link = () => host!.querySelector('[data-e2="app-switch-link"]');
  const remount = async (role: "admin" | "teacher" | null, accounts: readonly AccountKind[]) => {
    act(() => root?.unmount());
    host?.remove();
    await mount(true, role, accounts);
  };

  it("operater ima poveznicu na prekidač i kad čitanje ne uspije; administrator fakulteta je nema", async () => {
    stub(() => new Response(null, { status: 503 }));
    await mount(true, null, ["operator"]);
    expect(link()?.getAttribute("href")).toBe("/aplikacija/operater/prekidac-aplikacije");
    await remount("admin", ["institution_admin"]);
    expect(link()).toBeNull();
  });

  it("poveznica slijedi ovlast računa, ne ulogu ljuske: operater koji je i nastavnik je ima", async () => {
    stub(() => Response.json(health));
    // parseSession gives such an account the shell role "teacher"; the switch page still admits it (APP_SWITCH_ACCOUNTS).
    await remount("teacher", ["teacher", "operator"]);
    expect(link()?.getAttribute("href")).toBe("/aplikacija/operater/prekidac-aplikacije");
    await audit();
  });

  it("bez ovlasti nema poveznice ni kad uloga ljuske izostaje: nastavnik, administrator fakulteta, mrežni inženjer, administrator aplikacije, račun bez vrste", async () => {
    stub(() => Response.json(health));
    await remount("teacher", ["teacher"]);
    expect(link()).toBeNull();
    await remount("admin", ["institution_admin", "teacher"]);
    expect(link()).toBeNull();
    for (const accounts of [["network_engineer"], ["app_admin"], []] as const) {
      await remount(null, accounts);
      expect(link()).toBeNull();
    }
  });

  it("poveznicu na alarme ima samo operater, jer ih samo njemu poslužitelj daje (ARH-B2)", async () => {
    stub(() => Response.json(health));
    const alarms = () => host!.querySelector('[data-e2="health-alarms-link"]');
    await mount(true, null, ["operator"]);
    expect(alarms()?.getAttribute("href")).toBe("/aplikacija/operater/alarmi");
    for (const [role, accounts] of [["admin", ["institution_admin"]], [null, ["network_engineer"]], [null, ["app_admin"]], [null, []]] as const) {
      await remount(role, accounts);
      expect(alarms()).toBeNull();
    }
  });
});
