// @vitest-environment jsdom
// F4-PM2-R16 "Događaji sustava" as it runs in the browser: react-dom/client over a stubbed fetch.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { PAGES, SECURITY_KEY, SYSTEM_EVENTS, type Page } from "../../../routes";
import { HostContext } from "../../context";
import EventsPage from "./EventsPage";
import { eventsMessages as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;

async function mount(reply: () => Response) {
  vi.stubGlobal("fetch", async () => reply());
  const page = PAGES.find((p) => p.path === SYSTEM_EVENTS) as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role: null, institution: null } }, createElement(EventsPage)));
  });
  await act(async () => { await new Promise((done) => setTimeout(done, 0)); });
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null; host = null;
  vi.unstubAllGlobals();
});

const keyLink = () => [...host!.querySelectorAll("a")].find((a) => a.textContent?.includes(t.keyLink));

it("403 traži pristup operatera i ključ, s poveznicom na sigurnosni ključ i bez događaja", async () => {
  await mount(() => Response.json({ error: "forbidden" }, { status: 403 }));
  expect(host!.textContent).toContain(t.denied);
  expect(keyLink()?.getAttribute("href")).toBe(`/aplikacija${SECURITY_KEY}`);
  expect(host!.querySelectorAll("ol li")).toHaveLength(0);
  const r = await axe.run(host!, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } });
  expect(r.violations.map((v) => v.id)).toEqual([]);
});

it("nedostupan poslužitelj nudi ponovni pokušaj, a ne sigurnosni ključ", async () => {
  await mount(() => new Response("{}", { status: 503 }));
  expect(host!.textContent).toContain(t.unavailable);
  expect(keyLink()).toBeUndefined();
  expect([...host!.querySelectorAll("button")].map((b) => b.textContent)).toContain(t.retry);
});

it("exposes stable summary and chart controls without making event types or timestamps optional", async () => {
  const event = { seq: 2, at: new Date().toISOString(), kind: "job.failed", requestId: null, accountKind: null, fields: {} };
  await mount(() => Response.json({ events: [event], next: null }));
  expect([...host!.querySelectorAll("[data-appearance-block]")].map(el => el.getAttribute("data-appearance-block"))).toEqual(["event-summary","event-chart"]);
  const detail = host!.querySelector('[data-appearance-field="event-account"]');
  expect(detail?.textContent).toContain(t.account);
  expect(detail?.textContent).not.toContain(event.kind);
  expect(detail?.querySelector("time")).toBeNull();
});
