// @vitest-environment jsdom
// "Stanje sustava" as it runs in the browser: react-dom/client over a stubbed fetch with invented answers.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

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

function stub(healthResponse: () => Response | Promise<Response>) {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    return url.endsWith("/ready") ? Response.json(ready) : healthResponse();
  });
}

async function mount(settled = true) {
  const page = PAGES.find((p) => p.path === SYSTEM_HEALTH) as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role: null, institution: null } }, createElement(HealthPage)));
  });
  if (settled) await settle();
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null; host = null;
  vi.unstubAllGlobals();
});

const audit = async () => {
  const r = await axe.run(host!, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } });
  expect(r.violations.map((v) => v.id)).toEqual([]);
};

describe("Stanje sustava, inačice", () => {
  it("učitavanje: kartica je zauzeta, još nema tablice", async () => {
    stub(() => new Promise<Response>(() => {}));
    await mount(false);
    expect(host!.querySelector("table")).toBeNull();
    await audit();
  });

  it("očekivani par: redak aplikacije bez upozorenja, axe bez nalaza", async () => {
    stub(() => Response.json(health));
    await mount();
    expect(host!.textContent).toContain(t.webVersion);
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

  it("odbijeno (403) i greška: poruka s ponovnim pokušajem, ne prazna tablica", async () => {
    for (const status of [403, 500]) {
      stub(() => Response.json({ code: "forbidden" }, { status }));
      await mount();
      expect(host!.textContent).toContain(t.unavailable);
      expect(host!.querySelector("table")).toBeNull();
      expect([...host!.querySelectorAll("button")].some((b) => b.textContent === t.retry)).toBe(true);
      await audit();
      act(() => root?.unmount()); host!.remove();
    }
  });
});
