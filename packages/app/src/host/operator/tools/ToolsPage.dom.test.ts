// @vitest-environment jsdom
// MI-ALATI-WEB as it runs in the browser: react-dom/client over an invented source of answers.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { OPERATOR_TOOLS, PAGES, type Page } from "../../../routes";
import { HostContext } from "../../context";
import type { ToolId } from "./contract";
import { JOB_ID, runBody, TOOL_LIST } from "./fixtures";
import { toolsMessages as t } from "./messages.hr";
import { readList, readRun, type Answer, type ToolsSource } from "./read";
import ToolsPage from "./ToolsPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });

/** A source over raw answers, read exactly as the server's will be (readList, readRun); records every run asked. */
function source(list: Answer, run: (toolId: ToolId, targetId: string | null) => Answer) {
  const runs: { toolId: ToolId; targetId: string | null }[] = [];
  const value: ToolsSource = {
    list: async () => readList(list),
    run: async (toolId, targetId) => { runs.push({ toolId, targetId }); return readRun(run(toolId, targetId), { toolId, targetId }); },
  };
  return { value, runs };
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
const dialogButton = (label: string) => [...dialog()!.querySelectorAll("button")].find((b) => b.textContent?.startsWith(label))!;
const type = async (value: string) => {
  const input = host!.querySelector("input")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const audit = async () => {
  const r = await axe.run(host!, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } });
  expect(r.violations.map((v) => v.id)).toEqual([]);
};

describe("Alati za dijagnostiku i popravak", () => {
  it("bez rute na poslužitelju kaže da alati nisu ponuđeni i ne šalje nijedan zahtjev", async () => {
    const fetches = vi.fn();
    vi.stubGlobal("fetch", fetches);
    await mount(null);
    expect(text()).toContain(t.notOffered);
    expect(host!.querySelectorAll("button")).toHaveLength(0);
    expect(fetches).not.toHaveBeenCalled();
    await audit();
  });

  it("prije radnje traži potvrdu; odustajanje ne pokreće ništa", async () => {
    const tools = source({ status: 200, body: TOOL_LIST }, (id, target) => ({ status: 200, body: runBody(id, target) }));
    await mount(null, tools.value);
    expect(text()).toContain(t.tools.connection_check.name);
    expect(text()).toContain(t.readOnly);
    await click(t.tools.clear_cache.run);
    expect(dialog()?.textContent).toContain(t.confirmLog);
    expect(dialog()?.textContent).toContain(t.confirmChanges);
    await audit();
    await click(t.cancel);
    expect(dialog()).toBeNull();
    expect(tools.runs).toEqual([]);
  });

  it("potvrđena radnja pokazuje ishod, oznaku radnje i upis u dnevnik; ime iz odgovora se ne prikazuje", async () => {
    const tools = source({ status: 200, body: TOOL_LIST }, (id, target) => ({ status: 200, body: runBody(id, target, { actorName: "Iva Izmišljena" }) }));
    await mount(null, tools.value);
    await click(t.tools.connection_check.run);
    const confirm = dialogButton(t.tools.connection_check.run);
    await act(async () => { confirm.click(); });
    await settle();
    expect(tools.runs).toEqual([{ toolId: "connection_check", targetId: null }]);
    expect(dialog()).toBeNull();
    const result = host!.querySelector('[data-e2="tool-result"]')!;
    expect(result.getAttribute("data-outcome")).toBe("done");
    expect(result.textContent).toContain("all_reachable");
    expect(result.textContent).toContain("run-0001");
    expect(result.textContent).toContain("log-7f3a");
    expect(text()).not.toContain("Iva");
    // The network engineer gets the entry's ID, not a link to the administrator's log.
    expect(result.querySelector("a")).toBeNull();
    await audit();
  });

  it("administrator ustanove dobiva i poveznicu na dnevnik radnji", async () => {
    const tools = source({ status: 200, body: TOOL_LIST }, (id, target) => ({ status: 200, body: runBody(id, target) }));
    await mount("admin", tools.value);
    await click(t.tools.connection_check.run);
    const confirm = dialogButton(t.tools.connection_check.run);
    await act(async () => { confirm.click(); });
    await settle();
    expect(host!.querySelector('[data-e2="tool-result"] a')?.getAttribute("href")).toBe("/aplikacija/ustanova/dnevnik-radnji");
  });

  it("neispravna oznaka posla se odbija prije potvrde; ispravna ide u potvrdu i u zahtjev", async () => {
    const tools = source({ status: 200, body: TOOL_LIST }, (id, target) => ({ status: 200, body: runBody(id, target) }));
    await mount(null, tools.value);
    await click(t.tools.restart_stuck_job.run);
    expect(dialog()).toBeNull();
    expect(text()).toContain(t.jobIdInvalid);
    await type("../../etc");
    await click(t.tools.restart_stuck_job.run);
    expect(dialog()).toBeNull();
    await type(JOB_ID.toUpperCase());
    await click(t.tools.restart_stuck_job.run);
    expect(dialog()?.textContent).toContain(t.confirmTarget(JOB_ID));
    const confirm = dialogButton(t.tools.restart_stuck_job.run);
    await act(async () => { confirm.click(); });
    await settle();
    expect(tools.runs).toEqual([{ toolId: "restart_stuck_job", targetId: JOB_ID }]);
  });

  it("tuđi ili nepostojeći posao (404) i nepotvrđena radnja (500) ne prikazuju se kao izvršeni", async () => {
    let status = 404;
    const tools = source({ status: 200, body: TOOL_LIST }, (id, target) => ({ status, body: runBody(id, target) }));
    await mount(null, tools.value);
    await type(JOB_ID);
    await click(t.tools.restart_stuck_job.run);
    const confirm = () => dialogButton(t.tools.restart_stuck_job.run);
    await act(async () => { confirm().click(); });
    await settle();
    expect(dialog()?.textContent).toContain(t.refused.not_found);
    status = 500;
    await act(async () => { confirm().click(); });
    await settle();
    expect(dialog()?.textContent).toContain(t.unconfirmed);
    expect(host!.querySelector('[data-e2="tool-result"]')).toBeNull();
  });

  it("greška popisa nudi ponovni pokušaj, a 403 kaže da račun nema pravo", async () => {
    await mount(null, source({ status: 500, body: {} }, () => ({ status: 0 })).value);
    expect(text()).toContain(t.unavailable);
    expect(button(t.retry)).toBeDefined();
    act(() => root?.unmount()); host?.remove();
    await mount(null, source({ status: 403, body: {} }, () => ({ status: 0 })).value);
    expect(text()).toContain(t.forbidden);
    expect(button(t.retry)).toBeUndefined();
  });
});
