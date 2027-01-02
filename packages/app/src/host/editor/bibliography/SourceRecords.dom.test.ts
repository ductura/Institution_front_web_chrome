// @vitest-environment jsdom
// ED-FAK-05: the account list takes every type of source with its own fields. Invented texts only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { SOURCE_TYPES_V5 } from "../../../../../editor-core/src/document/document/schema.ts";
// Transformed with this file, so the lazy panel resolves at once.
import "./SourceRecordsPanel";
import { SourceRecords } from "./SourceRecords";
import { sourceKinds } from "./source-record-fields";

const call = vi.hoisted(() => vi.fn());
vi.mock("@/client/api", () => ({ createApi: () => call }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; call.mockReset(); });

const entry = (record: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  id: "s-1", record: { id: "s-1", ...record }, missing: [], requirement: null, hasStyleRule: true,
  createdAt: "2027-01-01T00:00:00.000Z", updatedAt: "2027-01-01T00:00:00.000Z", ...extra,
});
const ok = (body: unknown) => ({ ok: true, status: 200, body });

async function open(sources: unknown[], work?: unknown) {
  call.mockResolvedValueOnce(ok({ sources }));
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(h(SourceRecords, { assignmentId: "a-1", editable: true, work: work as never })));
  await click(host, "Izvori na računu");
  // The panel is loaded on demand; the list is there once its buttons are.
  await act(() => vi.waitFor(() => expect(host.textContent).toContain("Dodaj izvor")));
  return host;
}
const click = (host: HTMLElement, label: string) =>
  act(async () => { [...host.querySelectorAll("button")].find((b) => b.textContent === label)!.click(); });
const field = (host: HTMLElement, label: string) =>
  [...host.querySelectorAll("label")].find((l) => l.firstChild!.textContent!.trim() === label)?.querySelector("input,select") as HTMLInputElement;
function fill(control: HTMLInputElement, value: string) {
  const proto = control instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  act(() => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(control, value);
    control.dispatchEvent(new Event(control instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  });
}
const sent = () => call.mock.calls.at(-1)!;

it("offers every type of source and saves the fields of the chosen one", async () => {
  const host = await open([]);
  expect(call.mock.calls[0]![0]).toBe("student.work-source-entries.get");
  await click(host, "Dodaj izvor");
  expect([...field(host, "Vrsta").querySelectorAll("option")].map((o) => o.value).sort()).toEqual([...SOURCE_TYPES_V5].sort());
  fill(field(host, "Vrsta"), "standard");
  fill(field(host, "Naslov"), "Ogledna norma");
  fill(field(host, "Oznaka norme"), " HRN 0000 ");
  call.mockResolvedValueOnce(ok(entry({ type: "standard", title: "Ogledna norma" })));
  await click(host, "Spremi izvor");
  expect(sent()[0]).toBe("student.work-source-entries.put");
  expect(sent()[1].body.record).toMatchObject({ type: "standard", title: "Ogledna norma", standardNumber: "HRN 0000" });
  expect(sent()[1].body.record).not.toHaveProperty("publisher");
});

it("keeps what a held record has, and a cleared field of its type is not sent", async () => {
  const held = entry({ type: "thesis", title: "Ogledni rad", institution: "Sveučilište A", place: "Zagreb", thesisKind: "graduate", doi: "10.0000/x" });
  const host = await open([held]);
  await click(host, "Uredi zapis");
  expect(field(host, "Ustanova").value).toBe("Sveučilište A");
  fill(field(host, "Mjesto"), "");
  fill(field(host, "Vrsta rada"), "doctoral");
  call.mockResolvedValueOnce(ok(held));
  await click(host, "Spremi izvor");
  expect(sent()[1].body.record).toEqual({ id: "s-1", type: "thesis", title: "Ogledni rad", institution: "Sveučilište A", thesisKind: "doctoral", doi: "10.0000/x" });
});

it("says what is missing and when no style has a rule for the type", async () => {
  const host = await open([entry({ type: "caseLaw", title: "Ogledna odluka" }, { missing: ["court", "caseNumber"], hasStyleRule: false })]);
  expect(host.textContent).toContain(sourceKinds.caseLaw);
  expect(host.textContent).toContain("Nedostaje sud, broj predmeta");
  expect(host.textContent).toContain("Stil navođenja nema pravilo za ovu vrstu");
});

it("offers \"Dodaj u rad\" only for a work that can hold the record, and says when it is there", async () => {
  const held = entry({ type: "software", title: "Ogledni alat" });
  expect((await open([held])).textContent).not.toContain("Dodaj u rad");
  act(() => root!.unmount()); root = null; document.body.innerHTML = "";
  const sources: unknown[] = [];
  const dispatch = vi.fn(() => { sources.push({ id: "s-1" }); });
  const work = {
    isDestroyed: false, isEditable: true, view: { composing: false, dispatch },
    state: { doc: { attrs: { sources } }, tr: { setDocAttribute: () => ({}) } },
  };
  const host = await open([entry({ id: "11111111-1111-4111-8111-111111111111", type: "software", title: "Ogledni alat" })], work);
  await click(host, "Dodaj u rad");
  expect(dispatch).toHaveBeenCalledOnce();
  expect(document.activeElement?.textContent).toContain("Ogledni alat");
});

it("says that a standard without a designation is missing it", async () => {
  const host = await open([
    entry({ type: "standard", title: "Ogledna norma" }),
    entry({ type: "standard", title: "Druga norma", standardNumber: "HRN 0000" }),
  ]);
  expect(host.textContent).toContain("Nedostaje oznaka norme");
  expect(host.textContent!.match(/Nedostaje/g)).toHaveLength(1);
});
