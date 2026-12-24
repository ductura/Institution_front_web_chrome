// @vitest-environment jsdom
// D-338: the switch per faculty over a stubbed fetch with the contract's own vectors. A change goes out only after the
// confirmation, and only the server says what holds.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import vectors from "../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import { findForbiddenTerms } from "../../../../../../scripts/forbidden-terms/terms";
import { PAGES, type Page } from "../../../routes";
import { HostContext } from "../../context";
import { facultySettingsMessages } from "../faculty-settings/messages.hr";
import { rhythmUnitsHr as t } from "./messages.hr";
import type { RhythmUnit } from "./port";
import { RhythmUnits } from "./RhythmUnits";

vi.mock("../../settings/personal/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../settings/personal/store")>();
  const store = original.createPersonalStore({ read: async () => ({ kind: "unavailable" }), save: async () => ({ kind: "failed" }) }, null, null);
  return { ...original, personalStore: () => store };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

type Vector = { route: string; name: string; response: { status: number; body?: unknown } };
const unitsOf = (name: string) =>
  ((vectors as Vector[]).find((v) => v.route === "institution.admin-rhythm-units.get" && v.name === name)!.response.body as { units: RhythmUnit[] }).units;
const ALFA = "Fakultet Alfa (test)";
const BETA = "Fakultet Beta (test)";
const refusal = (status: number, error: string) => Response.json({ error, code: error, messageKey: `errors.${error}`, status }, { status });

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null; host = null;
  vi.unstubAllGlobals();
});

/** A server that keeps the switches; `answer` replaces its answer to a change (which it has then applied or not). */
async function mount({ units = unitsOf("units"), answer, applies = true, reads = [] }: {
  units?: readonly RhythmUnit[]; answer?: () => Response; applies?: boolean;
  /** What the reads answer, in order; a function changes what the server holds first (another administrator). */
  reads?: (Response | ((held: RhythmUnit[]) => RhythmUnit[]) | undefined)[];
} = {}) {
  let held = [...units];
  const writes: unknown[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(String(input), init);
    if (!request.url.endsWith("/api/v1/institution/admin/input-rhythm")) return new Response("{}", { status: 404 });
    if (request.method === "GET") {
      const next = reads.shift();
      if (next instanceof Response) return next;
      if (next !== undefined) held = next(held);
      return Response.json({ units: held });
    }
    const body = (await request.json()) as { unitId: string | null; enabled: boolean };
    writes.push(body);
    if (applies) held = held.map((u) => (u.unitId === body.unitId ? { ...u, enabled: body.enabled, changedByName: "Iva Primjer", changedAt: "2026-12-24T09:00:00.000Z" } : u));
    return answer?.() ?? Response.json(body);
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const page = PAGES.find((p) => p.path === "/ustanova/postavke-fakulteta") as Page;
  await act(async () => { root!.render(h(HostContext.Provider, { value: { base: "/aplikacija", page, role: "admin", institution: null } }, h(RhythmUnits))); });
  await settle();
  return writes;
}
const text = () => host!.textContent ?? "";
const row = (name: string) => host!.querySelector(`section[aria-label="${name}"]`)?.textContent ?? "";
const press = async (label: string) => {
  const button = [...host!.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === label || b.textContent === label);
  // As a browser does: the button pressed has the focus, and the dialog gives it back on closing.
  await act(async () => { button!.focus(); button!.click(); });
  await settle();
};

describe("Ritam tipkanja po fakultetu", () => {
  it("shows every faculty with its state and who changed it, and the row without a faculty in words", async () => {
    const writes = await mount();
    expect(row(ALFA)).toContain(t.off);
    expect(row(ALFA)).toContain("Zadnja promjena: Iva Primjer, 01.12.2026.");
    expect(row(BETA)).toContain(t.on);
    expect(row(BETA)).toContain(t.neverChanged);
    expect(row(t.rest)).toContain(t.restNote);
    expect(row(t.rest)).toContain("Zadnja promjena: 01.12.2026.");
    expect(text()).not.toContain("..");
    expect(writes).toEqual([]);
  });

  it("an institution that is one faculty has one row", async () => {
    await mount({ units: unitsOf("one-faculty") });
    expect(host!.querySelectorAll("h3")).toHaveLength(1);
    expect(text()).not.toContain(t.rest);
  });

  it("sends nothing before the confirmation, then one change for the faculty asked and shows what the server holds", async () => {
    const writes = await mount();
    await press(t.turnOffFor(BETA));
    expect(host!.querySelector("dialog")?.textContent).toContain(t.dialogTitle(BETA));
    expect(text()).toContain(t.dialogOff);
    await press(t.cancel);
    expect(writes).toEqual([]);
    await press(t.turnOffFor(BETA));
    await press(t.confirmOff);
    expect(writes).toEqual([{ unitId: "beta-test", enabled: false }]);
    expect(row(BETA)).toContain(t.off);
    expect(row(BETA)).toContain("Iva Primjer, 24.12.2026.");
    expect(text()).toContain(t.savedOff(BETA));
    expect(host!.querySelector("dialog[open]")).toBeNull();
  });

  it("switches on again, also the row without a faculty", async () => {
    const writes = await mount({ units: unitsOf("units").map((u) => ({ ...u, enabled: false })) });
    await press(t.turnOnFor(t.rest));
    expect(text()).toContain(t.dialogOn);
    await press(t.confirmOn);
    expect(writes).toEqual([{ unitId: null, enabled: true }]);
    expect(row(t.rest)).toContain(t.on);
    expect(row(ALFA)).toContain(t.off);
    expect(text()).toContain(t.savedOn(t.rest));
  });

  it("a lost answer is read back: applied is said as saved, not applied as not made", async () => {
    await mount({ answer: () => refusal(503, "unavailable") });
    await press(t.turnOffFor(BETA));
    await press(t.confirmOff);
    expect(text()).toContain(t.savedOff(BETA));
    act(() => root?.unmount()); host?.remove();
    await mount({ answer: () => refusal(503, "unavailable"), applies: false });
    await press(t.turnOffFor(BETA));
    await press(t.confirmOff);
    expect(text()).toContain(t.failed);
    expect(text()).not.toContain(t.savedOff(BETA));
    expect(row(BETA)).toContain(t.on);
  });

  it("claims nothing when the state cannot be read back", async () => {
    await mount({ answer: () => refusal(503, "unavailable"), reads: [undefined, refusal(503, "unavailable")] });
    await press(t.turnOffFor(BETA));
    await press(t.confirmOff);
    expect(text()).toContain(t.unconfirmed);
    expect(text()).not.toContain(t.savedOff(BETA));
  });

  it("says that speed and pauses go with the rhythm, before and at the switch", async () => {
    await mount();
    expect(text()).toContain("Bez njega se ne prikazuju ni pauze ni brzina pisanja. Student i nastavnik vide iste brojke.");
    await press(t.turnOffFor(BETA));
    expect(host!.querySelector("dialog")?.textContent).toContain("Ni student ni nastavnik neće vidjeti ritam, pauze ni brzinu pisanja.");
  });

  it("a change undone by another administrator before the read is not said as holding", async () => {
    await mount({ reads: [undefined, (held) => held.map((u) => (u.unitId === "beta-test" ? { ...u, enabled: true, changedByName: "Druga Osoba" } : u))] });
    await press(t.turnOffFor(BETA));
    await press(t.confirmOff);
    expect(text()).toContain(t.overtaken(BETA));
    expect(text()).not.toContain(t.savedOff(BETA));
    expect(row(BETA)).toContain(t.on);
    expect(row(BETA)).toContain("Druga Osoba");
  });

  it("an unknown outcome stays unknown in the row after the dialog is closed, until the state is read", async () => {
    await mount({ answer: () => refusal(503, "unavailable"), reads: [undefined, refusal(503, "unavailable"), refusal(503, "unavailable")] });
    await press(t.turnOffFor(BETA));
    await press(t.confirmOff);
    await press(t.cancel);
    expect(row(BETA)).toContain(t.unread);
    expect(row(BETA)).not.toContain(t.on);
    expect(row(BETA)).not.toContain(t.neverChanged);
    expect(row(ALFA)).toContain(t.off);
    await press(t.checkFor(BETA));
    expect(host!.querySelector('[role="alert"]')?.textContent).toBe(t.checkFailed);
    expect(row(BETA)).toContain(t.unread);
    await press(t.checkFor(BETA));
    expect(host!.querySelector('[role="alert"]')).toBeNull();
    expect(text()).toContain(t.checked(BETA));
    expect(row(BETA)).toContain(t.off);
  });

  it("two rows with an unknown outcome both stay unknown", async () => {
    const lost = () => refusal(503, "unavailable");
    await mount({ answer: lost, reads: [undefined, lost(), lost()] });
    for (const press1 of [t.turnOffFor(BETA), t.turnOnFor(ALFA)]) {
      await press(press1);
      await press(press1 === t.turnOnFor(ALFA) ? t.confirmOn : t.confirmOff);
      await press(t.cancel);
    }
    expect(row(BETA)).toContain(t.unread);
    expect(row(ALFA)).toContain(t.unread);
  });

  it("a saved change whose read fails keeps the section, the message and the focus", async () => {
    await mount({ reads: [undefined, refusal(503, "unavailable")] });
    await press(t.turnOffFor(BETA));
    await press(t.confirmOff);
    expect(host!.querySelector("dialog[open]")).toBeNull();
    expect(text()).toContain(t.savedOff(BETA));
    expect(row(ALFA)).toContain(t.off);
    expect(row(BETA)).toContain(t.unread);
    expect(document.activeElement?.getAttribute("aria-label")).toBe(t.checkFor(BETA));
  });

  it("the focus returns to the row's button after the save and after giving up", async () => {
    await mount();
    await press(t.turnOffFor(BETA));
    await press(t.cancel);
    expect(document.activeElement?.getAttribute("aria-label")).toBe(t.turnOffFor(BETA));
    await press(t.turnOffFor(BETA));
    await press(t.confirmOff);
    expect(document.activeElement?.getAttribute("aria-label")).toBe(t.turnOnFor(BETA));
  });

  it("a refused change says why and changes nothing", async () => {
    for (const [status, error, said] of [[403, "forbidden", facultySettingsMessages.denied], [422, "invalid_input", t.invalid]] as const) {
      await mount({ answer: () => refusal(status, error), applies: false });
      await press(t.turnOffFor(BETA));
      await press(t.confirmOff);
      expect(text()).toContain(said);
      expect(row(BETA)).toContain(t.on);
      act(() => root?.unmount()); host?.remove();
    }
  });

  it("a failed read shows no switch, only the failure and a retry", async () => {
    await mount({ reads: [refusal(503, "unavailable")] });
    expect(text()).toContain(facultySettingsMessages.unavailable);
    expect(text()).not.toContain(t.on);
    await press(facultySettingsMessages.retry);
    expect(row(ALFA)).toContain(t.off);
  });

  it("holds no forbidden term", () => {
    const lines = (Object.values(t) as unknown[]).map((v) => (typeof v === "function" ? String((v as (...a: string[]) => string)("01.12.2026.", "Iva Primjer")) : String(v)));
    for (const line of lines) expect({ line, hits: findForbiddenTerms(line) }).toEqual({ line, hits: [] });
  });
});
