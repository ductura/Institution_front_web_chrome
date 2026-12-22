// @vitest-environment jsdom
// A-05: what the retention page says after a hold was placed or released. Invented data only.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PAGES, type Page } from "../../../routes";
import { HostContext } from "../../context";
import { actionsHr } from "../../shared/actions/messages.hr";
import DataRetentionPage from "./DataRetentionPage";
import { retentionMessages as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
const SUBJECT = "c1301000-0000-4000-8000-000000000001";
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const text = () => host!.textContent ?? "";
const button = (label: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent === label)!;
const type = (label: string, value: string) => act(async () => {
  const id = [...host!.querySelectorAll("label")].find((l) => l.textContent?.startsWith(label))!.htmlFor;
  const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement;
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
});

/** Opens the holds tab; `statuses` are the answers to the writes, in order. Returns every request as "METHOD path". */
async function show(statuses: number[]) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const { pathname } = new URL(String(input instanceof Request ? input.url : input), "http://127.0.0.1");
    calls.push(`${init?.method ?? "GET"} ${pathname}`);
    if (init?.method === "POST") return Response.json({ error: "x", code: "x" }, { status: statuses.shift()! });
    return Response.json(pathname.includes("hold") ? { holds: [] } : { classes: [] });
  });
  const page = PAGES.find((p) => p.path === "/ustanova/cuvanje-podataka") as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role: "institution_admin", institution: null } as never }, createElement(DataRetentionPage))); });
  await settle();
  await act(async () => { ([...host!.querySelectorAll('[role="tab"]')].find((tab) => tab.textContent === t.tabHolds) as HTMLElement).click(); });
  await settle();
  return calls;
}
async function place(reference: string) {
  await type(t.holds.subjectType, "student");
  await type(t.holds.subject, SUBJECT);
  await type(t.holds.caseReference, reference);
  await act(async () => { button(t.holds.place).click(); });
  await settle();
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; vi.unstubAllGlobals(); });

describe("DataRetentionPage: the answer to a placed hold", () => {
  it("a lost answer does not say the hold was not placed, and the list is read again", async () => {
    const calls = await show([503]);
    const reads = () => calls.filter((c) => c.startsWith("GET") && c.includes("hold")).length;
    const before = reads();
    await place("IZM-2026-101");
    expect(text()).toContain(t.errors.unknown);
    expect(text()).not.toContain(t.errors.unavailable);
    expect(reads()).toBe(before + 1);
  });

  it("a refusal after a lost answer says the first attempt may have been saved", async () => {
    await show([503, 422]);
    await place("IZM-2026-102");
    await place("IZM-2026-102");
    expect(text()).toContain(actionsHr.afterUnknown.other);
    expect(text()).not.toContain(t.errors.invalid);
    expect(text()).not.toContain(t.holds.placed);
  });

  it("a plain refusal keeps its own sentence", async () => {
    await show([422]);
    await place("IZM-2026-103");
    expect(text()).toContain(t.errors.invalid);
  });
});
