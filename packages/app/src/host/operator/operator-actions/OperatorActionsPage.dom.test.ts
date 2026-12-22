// @vitest-environment jsdom
// Radnje operatera (ARH-E8, D-199): states loading / empty / error / denied, own institution only, filters. Entries are invented.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { operatorActionsMessages as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("../../context", () => ({ useHost: () => ({ role: "institution_admin" }) }));
let answer: () => Promise<Response> = async () => Response.json({});
vi.mock("./read", async (original) => {
  const real = await original<typeof import("./read")>();
  return { ...real, readOperatorActions: () => real.readOperatorActions({ baseUrl: "https://ductura.example.invalid", fetchImpl: () => answer() }) };
});

import OperatorActionsPage from "./OperatorActionsPage";

let root: Root | null = null;
let host: HTMLElement | null = null;
const entry = (n: number, over: Record<string, unknown> = {}) => ({
  entryId: `00000000-0000-4000-8000-0000000002${String(n).padStart(2, "0")}`, operatorId: "abcdef12-0000-4000-8000-000000000001",
  action: "sign_in", outcome: "succeeded", at: `2026-12-${String(10 + n).padStart(2, "0")}T09:00:00.000Z`,
  institutionId: "00000000-0000-4000-8000-00000000000a", ...over,
});

async function show(next: () => Promise<Response>) {
  answer = next;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => { root!.render(h(OperatorActionsPage)); });
  await act(async () => {});
}
const text = () => host!.textContent ?? "";
const rowsCount = () => host!.querySelectorAll("tbody tr").length;
const click = async (label: string) => { await act(async () => { [...host!.querySelectorAll("button")].find((b) => b.textContent === label)!.click(); }); };
const set = async (el: HTMLSelectElement, value: string) => {
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(el, value); el.dispatchEvent(new Event("change", { bubbles: true })); });
};
const field = (label: string) => host!.querySelector<HTMLSelectElement>(`#${CSS.escape([...host!.querySelectorAll("label")].find((l) => l.textContent === label)!.htmlFor)}`)!;

afterEach(() => { act(() => root?.unmount()); host?.remove(); document.body.innerHTML = ""; root = null; host = null; });

describe("OperatorActionsPage", () => {
  it("učitavanje: dok odgovor ne stigne kartica je zauzeta, bez tablice", async () => {
    answer = () => new Promise<Response>(() => {});
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await act(async () => { root!.render(h(OperatorActionsPage)); });
    expect(host.querySelector("table")).toBeNull();
    expect(host.querySelector("[aria-busy='true']")).not.toBeNull();
  });

  it("prazno: kaže da operater nije ništa radio", async () => {
    await show(async () => Response.json({ entries: [], truncated: false }));
    expect(text()).toContain(t.emptyBody);
  });

  it("greška: poruka i ponovni pokušaj čita opet", async () => {
    let calls = 0;
    await show(async () => (calls++ === 0 ? Response.json({ error: "unavailable" }, { status: 503 }) : Response.json({ entries: [entry(1)], truncated: false })));
    expect(text()).toContain(t.unavailable);
    await click(t.retry);
    await act(async () => {});
    expect(rowsCount()).toBe(1);
  });

  it.each([401, 403])("odbijeno %s: nema ovlasti, bez tablice", async (status) => {
    await show(async () => Response.json({ error: "forbidden" }, { status }));
    expect(text()).toContain(t.denied);
    expect(host!.querySelector("table")).toBeNull();
  });

  it("samo svoja ustanova: odgovor koji miješa ustanove ne prikazuje nijedan zapis", async () => {
    await show(async () => Response.json({ truncated: false, entries: [entry(1), entry(2, { institutionId: "00000000-0000-4000-8000-00000000000b" })] }));
    expect(host!.querySelector("table")).toBeNull();
    expect(text()).toContain(t.unavailable);
  });

  it("zapisi, filtar radnje sužava, poništi vraća sve; napomena o skraćenju", async () => {
    await show(async () => Response.json({ truncated: true, entries: [entry(1), entry(2, { action: "alarm", outcome: "failed" })] }));
    expect(rowsCount()).toBe(2);
    expect(text()).toContain("Nije uspjelo");
    expect(text()).toContain("Operater abcdef12");
    await set(field(t.filterAction), "alarm");
    expect(rowsCount()).toBe(1);
    await click(t.filterReset);
    expect(rowsCount()).toBe(2);
    expect(text()).toContain(t.truncated.replace("{count}", "2"));
    expect(text()).toContain(t.privacy);
  });

  it("ARH-S9d: novi izvori imaju naziv i u filtru su, a nepoznata vrsta je opisana riječima", async () => {
    await show(async () => Response.json({ truncated: false, entries: [entry(1, { action: "app_state" }), entry(2, { action: "institution_branding" }), entry(3, { action: "brand_new_kind" })] }));
    expect(rowsCount()).toBe(3);
    expect(host!.innerHTML).not.toContain("brand_new_kind");
    expect([...field(t.filterAction).options].map((o) => o.value)).toEqual(["", "institution_branding", "app_state", "other"]);
    await set(field(t.filterAction), "app_state");
    expect(rowsCount()).toBe(1);
    expect(host!.querySelector("tbody")!.textContent).toContain("Promjena stanja aplikacije");
  });
});
