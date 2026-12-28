// @vitest-environment jsdom
// MI-ALATI-WEB as it runs in the browser: react-dom/client over an invented source of answers
// (the shape of Institution_server#1380, network-tools-v1).
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { OPERATOR_TOOLS, PAGES, type Page } from "../../../routes";
import { HostContext } from "../../context";
import type { ToolId } from "./contract";
import { list, OLD_RUN, run, runAnswer, RUN_ID } from "./fixtures";
import { toolsMessages as t } from "./messages.hr";
import { readList, readRun, type Answer, type ToolsSource } from "./read";
import ToolsPage from "./ToolsPage";

// The date formatters read the person's region from the personal settings; no answer from the server here, so the
// defaults hold and the stubbed fetch only sees the calls of the page itself.
vi.mock("../../settings/personal/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../settings/personal/store")>();
  const store = original.createPersonalStore({ read: async () => ({ kind: "unavailable" }), save: async () => ({ kind: "failed" }) }, null, null);
  return { ...original, personalStore: () => store };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });

/** A source over raw answers, read exactly as the server's will be (readList, readRun); records every list read and run. */
function source(lists: () => Answer, runAnswerOf: (tool: ToolId) => Answer) {
  const runs: ToolId[] = [];
  let reads = 0;
  const value: ToolsSource = {
    list: async () => { reads += 1; return readList(lists()); },
    run: async (tool) => { runs.push(tool); return readRun(runAnswerOf(tool), tool); },
  };
  return { value, runs, reads: () => reads };
}

async function mount(role: "admin" | null, tools?: ToolsSource) {
  const page = PAGES.find((p) => p.path === OPERATOR_TOOLS) as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role, institution: null } }, createElement(ToolsPage, tools ? { source: tools } : {})));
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
const button = (label: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent?.trim() === label);
const click = async (label: string) => { await act(async () => { button(label)!.click(); }); await settle(); };
const dialog = () => host!.querySelector("dialog[open]");
/** The dialog's own button (its text also holds the hidden busy label). */
const confirmIn = async (label: string) => {
  const target = [...dialog()!.querySelectorAll("button")].find((b) => b.textContent?.startsWith(label))!;
  await act(async () => { target.click(); });
  await settle();
};
// Only real runs are rows of a trail list; a tool without runs shows its empty line.
const trailRows = () => host!.querySelectorAll('ul[aria-label^="Pokretanja alata"] > li').length;
const audit = async () => {
  const r = await axe.run(host!, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } });
  expect(r.violations.map((v) => v.id)).toEqual([]);
};

describe("Alati za dijagnostiku i popravak", () => {
  it("bez rute na poslužitelju (404) kaže da alati nisu ponuđeni i nema nijednog gumba", async () => {
    await mount(null, source(() => ({ status: 404, body: {} }), () => ({ status: 0 })).value);
    expect(text()).toContain(t.notOffered);
    expect(host!.querySelectorAll("button")).toHaveLength(0);
    await audit();
  });

  it("trag je u odjeljku svog alata, a zadnje pokretanje i ishod pišu riječima", async () => {
    const newest = run("connection_check", { runId: RUN_ID });
    await mount(null, source(() => ({ status: 200, body: list([newest, OLD_RUN]) }), () => ({ status: 0 })).value);
    const card = (name: string) => [...host!.querySelectorAll("section[aria-labelledby]")].find((c) => c.querySelector("h2")?.textContent === name)!;
    const check = card(t.tools.connection_check.name);
    expect(check.textContent).toContain(t.lastRun);
    expect(check.textContent).toContain(t.outcomes.completed);
    expect(check.textContent).not.toContain(OLD_RUN.runId);
    expect(check.querySelectorAll('ul[aria-label^="Pokretanja alata"] > li')).toHaveLength(1);
    const clear = card(t.tools.cache_clear.name);
    expect(clear.getAttribute("data-appearance-block")).toBe("tool-cache-clear");
    expect(check.getAttribute("data-appearance-element")).toBe("tool-connection-check");
    expect(clear.textContent).toContain(t.outcomes.open);
    expect(clear.textContent).toContain(OLD_RUN.runId);
    expect(card(t.tools.stuck_job_restart.name).querySelector('ul[aria-label^="Pokretanja alata"]')).toBeNull();
    await audit();
  });

  it("alat bez prava (allowed: false) nema gumb; skraćen trag bez pokretanja ne tvrdi da alat nije pokrenut", async () => {
    const body = list([OLD_RUN], { truncated: true });
    body.tools = body.tools.map((tool) => ({ ...tool, allowed: tool.tool !== "connection_check" }));
    await mount(null, source(() => ({ status: 200, body }), () => ({ status: 0 })).value);
    expect(button(t.tools.connection_check.run)).toBeUndefined();
    expect(button(t.tools.cache_clear.run)).toBeDefined();
    expect(text()).toContain(t.refused.forbidden);
    expect(text()).toContain(t.trailNotAmongShown);
    expect(text()).not.toContain(t.trailEmpty);
    expect(text()).toContain(t.trailTruncated);
  });

  it("pokazuje katalog i trag; alat koji poslužitelj ne može pokrenuti nema gumb", async () => {
    await mount(null, source(() => ({ status: 200, body: list() }), () => ({ status: 0 })).value);
    expect(text()).toContain(t.tools.connection_check.name);
    expect(text()).toContain(t.kinds.diagnostic);
    expect(button(t.tools.stuck_job_restart.run)).toBeUndefined();
    expect(text()).toContain(t.notRunnable);
    expect(trailRows()).toBe(1);
    expect(text()).toContain(t.outcomes.open);
    expect(text()).toContain(OLD_RUN.actorId);
    await audit();
  });

  it("prije radnje traži potvrdu; odustajanje ne pokreće ništa", async () => {
    const tools = source(() => ({ status: 200, body: list() }), (tool) => ({ status: 200, body: runAnswer(tool as "cache_clear") }));
    await mount(null, tools.value);
    await click(t.tools.cache_clear.run);
    expect(dialog()?.textContent).toContain(t.confirmLog);
    expect(dialog()?.textContent).toContain(t.confirmChanges);
    await audit();
    await click(t.cancel);
    expect(dialog()).toBeNull();
    expect(tools.runs).toEqual([]);
  });

  it("potvrđena radnja pokazuje nalaz i oznaku, a trag se ponovno čita; ime iz odgovora se ne prikazuje", async () => {
    let runs: unknown[] = [OLD_RUN];
    const tools = source(() => ({ status: 200, body: list(runs) }), () => {
      runs = [run("connection_check"), OLD_RUN];
      return { status: 200, body: runAnswer("connection_check", { actorName: "Iva Ogledna" }) };
    });
    await mount(null, tools.value);
    await click(t.tools.connection_check.run);
    await confirmIn(t.tools.connection_check.run);
    expect(tools.runs).toEqual(["connection_check"]);
    expect(dialog()).toBeNull();
    const result = host!.querySelector('[data-e2="tool-result"]')!;
    expect(result.getAttribute("data-outcome")).toBe("completed");
    expect(result.textContent).toContain("ne odgovara");
    expect(result.textContent).toContain("412 ms");
    expect(result.textContent).toContain(RUN_ID);
    // The marks sit in a closed disclosure, the outcome is said once (in the result), not again as "last run" rows.
    expect(result.querySelector("details")?.hasAttribute("open")).toBe(false);
    expect(result.closest("section[aria-labelledby]")!.textContent).not.toContain(t.lastRun);
    expect(tools.reads()).toBe(2);
    expect(trailRows()).toBe(2);
    expect(text()).not.toContain("Iva");
    await audit();
  });

  it("administrator ustanove vidi iste alate i trag", async () => {
    await mount("admin", source(() => ({ status: 200, body: list() }), () => ({ status: 0 })).value);
    expect(button(t.tools.connection_check.run)).toBeDefined();
    expect(trailRows()).toBe(1);
  });

  it("neuspio alat (503) je u tragu, a nepotvrđena radnja (500) i previše pokretanja (429) ne prikazuju se kao izvršeni", async () => {
    let status = 503;
    const tools = source(() => ({ status: 200, body: list() }), (tool) => ({ status, body: runAnswer(tool as "cache_clear") }));
    await mount(null, tools.value);
    await click(t.tools.cache_clear.run);
    await confirmIn(t.tools.cache_clear.run);
    expect(dialog()?.textContent).toContain(t.refused.failed);
    expect(tools.reads()).toBe(2);
    status = 429;
    await confirmIn(t.tools.cache_clear.run);
    expect(dialog()?.textContent).toContain(t.refused.too_many);
    status = 500;
    await confirmIn(t.tools.cache_clear.run);
    expect(dialog()?.textContent).toContain(t.unconfirmed);
    expect(host!.querySelector('[data-e2="tool-result"]')).toBeNull();
    expect(tools.reads()).toBe(2);
  });

  it("greška popisa nudi ponovni pokušaj, a 403 kaže da račun nema pravo", async () => {
    let status = 500;
    const tools = source(() => (status === 200 ? { status, body: list() } : { status, body: {} }), () => ({ status: 0 }));
    await mount(null, tools.value);
    expect(text()).toContain(t.unavailable);
    status = 200;
    await click(t.retry);
    expect(button(t.tools.connection_check.run)).toBeDefined();
    act(() => root?.unmount()); host?.remove();
    await mount(null, source(() => ({ status: 403, body: {} }), () => ({ status: 0 })).value);
    expect(text()).toContain(t.forbidden);
    expect(button(t.retry)).toBeUndefined();
  });
});
