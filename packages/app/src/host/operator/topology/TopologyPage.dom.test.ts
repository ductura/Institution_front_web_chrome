// @vitest-environment jsdom
// "Topologija sustava" as it runs in the browser: react-dom/client over a stubbed fetch with invented answers.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PAGES, SYSTEM_HEALTH, type Page } from "../../../routes";
import { HostContext } from "../../context";
import { topologyPageMessages as t } from "./pageMessages.hr";
import TopologyPage from "./TopologyPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const health = { status: "ok", state: "degraded", apiVersion: "1.154.0", serverVersion: "1.154.0", minClientVersion: "0.1.0" };
const ready = { status: "ready", capabilities: { database: "ok", storage: "nije_konfigurirano", signing: "ok", queue: "nedostupno" } };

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
    root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role: null, institution: null, accounts: ["network_engineer"] } }, createElement(TopologyPage)));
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

describe("Topologija sustava", () => {
  it("učitavanje: poruka o stanju, još nema popisa", async () => {
    stub(() => new Promise<Response>(() => {}));
    await mount(false);
    expect(host!.querySelector("[role=status]")?.textContent).toBe(t.loading);
    expect(host!.querySelector("ul")).toBeNull();
    await audit();
  });

  it("popis: svaki dio je poveznica sa stanjem u riječi, a shema je skrivena od čitača", async () => {
    stub(() => Response.json(health));
    await mount();
    const items = [...host!.querySelectorAll("[data-e2=topology-list] li")];
    expect(items).toHaveLength(8);
    const queue = items.find((li) => li.querySelector("a")?.textContent === t.nodes.queue)!;
    expect(queue.textContent).toContain(t.states.down);
    expect(queue.querySelector("a")?.getAttribute("href")).toBe("/aplikacija/operater/infrastruktura");
    const srv = items.find((li) => li.querySelector("a")?.textContent === t.nodes.srv)!;
    expect(srv.textContent).toContain(t.states.slow);
    expect(items.find((li) => li.querySelector("a")?.textContent === t.nodes.email)!.textContent).toContain(t.states.unknown);
    expect(host!.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(host!.querySelectorAll("svg a[data-state]")).toHaveLength(8);
    await audit();
  }, 30000);

  it("greška: poruka s ponovnim pokušajem, ne prazna shema", async () => {
    stub(() => Response.json({ code: "forbidden" }, { status: 500 }));
    await mount();
    expect(host!.textContent).toContain(t.unavailable);
    expect(host!.querySelector("svg")).toBeNull();
    expect([...host!.querySelectorAll("button")].some((b) => b.textContent === t.retry)).toBe(true);
    await audit();
  });
});




