// @vitest-environment jsdom
// "Dnevnik radnji operatera" in the browser: react-dom/client over a stubbed fetch with invented answers.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { OPERATOR_LOG, PAGES, type Page } from "../../../routes";
import { HostContext } from "../../context";
import { operatorLogMessages as t } from "./messages.hr";
import OperatorLogPage from "./OperatorLogPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const INST_A = "11111111-1111-4111-8111-111111111111";
const entry = (seq: number, over: object = {}) => ({
  seq, at: "2026-12-10T10:00:00.000Z", actorKind: "account", actorId: null, actorRole: "operator", actorName: null,
  systemJob: null, action: "log_read", subjectKind: "none", subjectId: null, requestId: null, sessionId: null, deviceLabel: null, ...over,
});
const urls: string[] = [];
const stub = (answer: () => Response | Promise<Response>) => vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
  urls.push(String(input instanceof Request ? input.url : input));
  return answer();
});

async function mount(settled = true) {
  const page = PAGES.find((p) => p.path === OPERATOR_LOG) as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role: null, institution: null } }, createElement(OperatorLogPage)));
  });
  if (settled) await settle();
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null; host = null; urls.length = 0;
  vi.unstubAllGlobals();
});

const audit = async () => {
  const r = await axe.run(host!, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } });
  expect(r.violations.map((v) => v.id)).toEqual([]);
};

describe("Dnevnik radnji operatera, stanja", () => {
  it("učitavanje: kartica je zauzeta, još nema tablice", async () => {
    stub(() => new Promise<Response>(() => {}));
    await mount(false);
    expect(host!.querySelector("table")).toBeNull();
    await audit();
  });

  it("zapisi: tablica s retcima, filter po ustanovi sužava prikaz, axe bez nalaza", async () => {
    stub(() => Response.json({ entries: [entry(1, { action: "deadline_changed", subjectKind: "institution", subjectId: INST_A }), entry(2)], next: null }));
    await mount();
    expect(host!.querySelectorAll("tbody tr")).toHaveLength(2);
    expect(urls[0]).toContain("/api/v1/ops/action-log");
    const select = host!.querySelectorAll("select")[0] as HTMLSelectElement;
    await act(async () => {
      select.value = INST_A;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(host!.querySelectorAll("tbody tr")).toHaveLength(1);
    await audit();
  });

  it("prazno: poruka da nema zapisa, ne tablica", async () => {
    stub(() => Response.json({ entries: [], next: null }));
    await mount();
    expect(host!.textContent).toContain(t.emptyBody);
    expect(host!.querySelector("table")).toBeNull();
    await audit();
  });

  it("greška: poruka i ponovni pokušaj; prazan odgovor nije prazan popis", async () => {
    stub(() => new Response(null, { status: 200 }));
    await mount();
    expect(host!.textContent).toContain(t.unavailable);
    expect(host!.textContent).not.toContain(t.emptyBody);
    expect([...host!.querySelectorAll("button")].some((b) => b.textContent === t.retry)).toBe(true);
    await audit();
  });

  it.each([401, 403])("odbijeno (%s): nijedan zapis, poruka o pristupu", async (status) => {
    stub(() => Response.json({ entries: [entry(1)], next: null }, { status }));
    await mount();
    expect(host!.textContent).toContain(t.denied);
    expect(host!.querySelector("table")).toBeNull();
    await audit();
  });
});
