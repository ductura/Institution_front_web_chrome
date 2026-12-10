// @vitest-environment jsdom
// MI-TOPOLOGIJA as it runs in the browser: react-dom/client over a stubbed fetch with invented answers.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PAGES, SYSTEM_TOPOLOGY, type Page } from "../../../routes";
import { HostContext } from "../../context";
import { topologyMessages as t } from "./messages.hr";
import TopologyPage from "./TopologyPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const health = { status: "ok", state: "ok", apiVersion: "1.0.0", serverVersion: "1.0.0", minClientVersion: "1.0.0" };
const ready = { status: "ready", capabilities: { database: "ok", storage: "ok", signing: "nedostupno", queue: "nije_konfigurirano" } };

function stub(readyResponse: () => Response, healthResponse: () => Response = () => Response.json(health)) {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    return url.endsWith("/ready") ? readyResponse() : healthResponse();
  });
}

async function mount() {
  const page = PAGES.find((p) => p.path === SYSTEM_TOPOLOGY) as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role: null, institution: null } }, createElement(TopologyPage)));
  });
  await settle();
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
  it("prikazuje sve komponente, stanje riječju i prolazi axe", async () => {
    stub(() => Response.json(ready));
    await mount();
    expect(host!.querySelectorAll("tbody tr").length).toBe(7);
    expect(host!.textContent).toContain(t.states.nedostupno);
    expect(host!.textContent).toContain(t.notReported);
    await audit();
  });

  it("503 na /ready: upozorenje (role=alert) i baza nije 'u redu'", async () => {
    stub(() => Response.json({ code: "unavailable" }, { status: 503 }));
    await mount();
    expect(host!.querySelector('[role="alert"]')?.textContent).toBe(t.notReady);
    const dbRow = [...host!.querySelectorAll("tbody tr")].find((r) => r.textContent?.includes(t.nodes.database))!;
    expect(dbRow.textContent).not.toContain(t.states.ok);
    await audit();
  });

  it("neuspjelo čitanje je greška s ponovnim pokušajem, ne prazna tablica", async () => {
    stub(() => Response.json(ready), () => Response.json({}, { status: 500 }));
    await mount();
    expect(host!.textContent).toContain(t.unavailable);
    expect(host!.querySelectorAll("tbody tr").length).toBe(0);
    expect([...host!.querySelectorAll("button")].some((b) => b.textContent === t.retry)).toBe(true);
    await audit();
  });
});
