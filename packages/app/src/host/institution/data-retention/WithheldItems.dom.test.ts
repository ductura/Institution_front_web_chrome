// @vitest-environment jsdom
// R-152: withheld items of a hold on the data retention page, over the real client. Invented data only.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { HostContext } from "../../context";
import DataRetentionPage from "./DataRetentionPage";
import { retentionMessages } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const t = retentionMessages.withheld;
const STANDING = "b1520000-0000-4000-8000-000000000001";
const RELEASED = "b1520000-0000-4000-8000-000000000002";
const PERSON = "d1520000-0000-4000-8000-000000000001";
const hold = (holdId: string, released: boolean) => ({
  holdId, subjectType: "work", subjectId: "rad-1", caseReference: released ? "S-2" : "S-1", placedBy: PERSON, placedAt: "2026-11-20T09:00:00.000Z",
  releasedBy: released ? PERSON : null, releasedAt: released ? "2026-11-22T09:00:00.000Z" : null,
});
const item = (n: number) => ({ itemId: `e1520000-0000-4000-8000-00000000000${String(n)}`, itemType: "private_note", basis: "student_privacy", itemDate: "2026-11-05", recordedBy: PERSON, recordedAt: "2026-11-21T09:15:00.000Z" });
const refusal = (status: number) => Response.json({ error: "refused", code: "refused", messageKey: "errors.refused", status }, { status });

let root: Root;
let host: HTMLElement;
let holds: ReturnType<typeof hold>[];
let items: ReturnType<typeof item>[];
let sent: unknown[];
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 5)); });

async function open(write: () => Response = () => { items.push(item(9)); return Response.json({ itemId: item(9).itemId }, { status: 201 }); }) {
  sent = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const { pathname } = new URL(String(input instanceof Request ? input.url : input), "https://ductura.example.invalid");
    if (init?.method === "POST") { sent.push(JSON.parse(String(init.body))); return write(); }
    if (pathname.endsWith("/withheld-items")) return Response.json({ items });
    return pathname.endsWith("/legal-holds") ? Response.json({ holds }) : Response.json({ classes: [] });
  });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  const value = { role: "admin", base: "/aplikacija", page: { label: "Čuvanje podataka" } } as never;
  await act(async () => { root.render(createElement(HostContext.Provider, { value }, createElement(DataRetentionPage))); });
  await settle();
  await act(async () => { [...host.querySelectorAll<HTMLElement>("[role=tab]")].at(-1)!.click(); });
}
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

const section = () => host.querySelector<HTMLElement>(`section[aria-label="${t.title}"]`)!;
const control = (label: string) => document.getElementById([...section().querySelectorAll("label")].find((l) => l.textContent === label)!.htmlFor) as HTMLInputElement | HTMLSelectElement;
async function put(label: string, value: string) {
  const element = control(label);
  const select = element instanceof HTMLSelectElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(select ? HTMLSelectElement.prototype : HTMLInputElement.prototype, "value")!.set!.call(element, value);
    element.dispatchEvent(new Event(select ? "change" : "input", { bubbles: true }));
  });
  await settle();
}
const send = async () => { await act(async () => { section().querySelector("form")!.requestSubmit(); }); await settle(); };
async function fill() { await put(t.type, "other"); await put(t.date, "5. 11. 2026."); await put(t.basis, "legal_provision"); }

it("a recorded item is listed by kind, date and basis, and the form has no field for text", async () => {
  holds = [hold(STANDING, false)]; items = [];
  await open();
  await put(t.hold, STANDING);
  expect(section().textContent).toContain(t.empty);
  expect(section().querySelectorAll("textarea, input:not([type=date]):not([placeholder='dd. mm. gggg.'])")).toHaveLength(0);
  await fill();
  await send();
  expect(sent).toEqual([{ itemType: "other", itemDate: "2026-11-05", basis: "legal_provision", requestKey: expect.any(String) }]);
  expect(section().textContent).toContain(t.saved);
  const row = section().querySelector("li")!.textContent!;
  for (const text of [t.types.private_note, t.dated("5. 11. 2026."), t.basisOf(t.bases.student_privacy)]) expect(row).toContain(text);
  expect(section().textContent).not.toContain(PERSON);
  expect(control(t.type).value).toBe("");
});

it("an empty form and a day after today send nothing", async () => {
  holds = [hold(STANDING, false)]; items = [];
  await open();
  await put(t.hold, STANDING);
  await send();
  for (const text of [t.typeMissing, t.dateMissing, t.basisMissing]) expect(section().textContent).toContain(text);
  await fill();
  await put(t.date, "5. 11. 2999.");
  await send();
  expect(section().textContent).toContain(t.dateRange);
  expect(sent).toEqual([]);
});

it("a released hold keeps its items readable, without the form", async () => {
  holds = [hold(RELEASED, true)]; items = [item(1)];
  await open();
  await put(t.hold, RELEASED);
  expect(section().querySelectorAll("li")).toHaveLength(1);
  expect(section().textContent).toContain(t.closed);
  expect(section().querySelector("form")).toBeNull();
});

it("a hold released meanwhile (409) says so and closes the form", async () => {
  holds = [hold(STANDING, false)]; items = [];
  await open(() => { holds = [hold(STANDING, true)]; return refusal(409); });
  await put(t.hold, STANDING);
  await fill();
  await send();
  expect(section().querySelector("[role=alert]")!.textContent).toBe(t.refusedReleased);
  expect(section().querySelector("form")).toBeNull();
});

it("an unknown outcome keeps the entry and says to check the list", async () => {
  holds = [hold(STANDING, false)]; items = [];
  await open(() => refusal(503));
  await put(t.hold, STANDING);
  await fill();
  await send();
  expect(section().querySelector("[role=alert]")!.textContent).toBe(t.unconfirmed);
  expect([control(t.type).value, control(t.basis).value]).toEqual(["other", "legal_provision"]);
});
