// @vitest-environment jsdom
// "Alarmi i incidenti" as it runs in the browser: react-dom/client over a stubbed fetch with invented answers.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ALARMS, PAGES, type Page } from "../../../routes";
import { HostContext } from "../../context";
import AlarmsPage from "./AlarmsPage";
import { actionsHr as actionTexts } from "../../shared/actions/messages.hr";
import { alarmsMessages as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const ID = "00000000-0000-4000-8000-000000000001";
const INC = "10000000-0000-4000-8000-000000000001";
const alarm = { alarmId: ID, kind: "ready_database", category: "operational", firstRaisedAt: "2026-12-01T08:00:00.000Z", lastRaisedAt: "2026-12-01T09:00:00.000Z", raiseCount: 2, resolvedAt: null, acknowledgedAt: null, acknowledgedBy: null };
const incident = { incidentId: INC, institutionId: null, alarmId: ID, state: "investigating", publicMessage: "Radimo na tome.", openedAt: "2026-12-01T09:00:00.000Z", updatedAt: "2026-12-01T09:10:00.000Z", resolvedAt: null };
const entry = { entryId: "30000000-0000-4000-8000-000000000001", kind: "incident_opened", alarmId: ID, incidentId: INC, state: "investigating", note: "Ogledna bilješka", publicMessage: null, operatorId: "20000000-0000-4000-8000-000000000001", at: "2026-12-01T09:00:00.000Z" };

type Handler = (body: unknown) => Response | Promise<Response>;
function stub(routes: Record<string, Handler>) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(String(input), init);
    const key = `${request.method} ${new URL(request.url).pathname.replace("/api/v1/ops", "")}`;
    calls.push(key);
    const text = await request.clone().text();
    const handler = routes[key];
    return handler ? handler(text === "" ? undefined : JSON.parse(text)) : Response.json({ error: "not_found" }, { status: 404 });
  });
  return calls;
}
const reads = (alarms: unknown[], incidents: unknown[], journal: unknown[] = []): Record<string, Handler> => ({
  "GET /alarms": () => Response.json({ alarms, truncated: false }),
  "GET /incidents": () => Response.json({ incidents, journal, truncated: false }),
});

async function mount(settled = true) {
  const page = PAGES.find((p) => p.path === ALARMS) as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role: null, institution: null } }, createElement(AlarmsPage)));
  });
  if (settled) await settle();
}
const button = (label: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent?.includes(label)) as HTMLButtonElement;
const click = async (el: HTMLElement) => { await act(async () => { el.click(); }); await settle(); };
const type = async (el: HTMLTextAreaElement, value: string) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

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

describe("Alarmi i incidenti: stanja", () => {
  it("učitavanje: kartica je zauzeta, još nema popisa", async () => {
    stub({ "GET /alarms": () => new Promise<Response>(() => {}), "GET /incidents": () => new Promise<Response>(() => {}) });
    await mount(false);
    expect(host!.querySelector("[data-e2='alarms-open']")).toBeNull();
    await audit();
  });

  it("prazno: kaže da nema otvorenih alarma ni incidenata", async () => {
    stub(reads([], []));
    await mount();
    expect(host!.textContent).toContain(t.open.empty);
    expect(host!.textContent).toContain(t.incidents.empty);
    await audit();
  });

  it("greška: poruka i gumb za ponovni pokušaj koji ponovno čita", async () => {
    let fail = true;
    const calls = stub({ ...reads([alarm], []), "GET /alarms": () => (fail ? Response.json({ error: "unavailable" }, { status: 503 }) : Response.json({ alarms: [alarm], truncated: false })) });
    await mount();
    expect(host!.textContent).toContain(t.unavailable);
    expect(host!.querySelector("[data-e2='alarm']")).toBeNull();
    await audit();
    fail = false;
    await click(button(t.retry));
    expect(host!.querySelector("[data-e2='alarm']")).not.toBeNull();
    expect(calls.filter((c) => c === "GET /alarms")).toHaveLength(2);
  });

  it("odbijeno (403): nijedan alarm se ne prikazuje", async () => {
    stub({ "GET /alarms": () => Response.json({ error: "forbidden" }, { status: 403 }), "GET /incidents": () => Response.json({ error: "forbidden" }, { status: 403 }) });
    await mount();
    expect(host!.textContent).toContain(t.denied);
    expect(host!.querySelector("[data-e2='alarm']")).toBeNull();
    await audit();
  });

  it("podaci: otvoreni alarm na vrhu, incident s bilješkom i porukom, axe bez nalaza", async () => {
    const resolved = { ...alarm, alarmId: "00000000-0000-4000-8000-000000000002", resolvedAt: "2026-12-01T10:00:00.000Z" };
    stub(reads([resolved, alarm], [incident], [entry]));
    await mount();
    const order = [...host!.querySelectorAll("[data-e2='alarm']")].map((n) => n.getAttribute("data-alarm"));
    expect(order).toEqual([ID, resolved.alarmId]);
    expect(host!.textContent).toContain("Radimo na tome.");
    expect(host!.textContent).toContain("Ogledna bilješka");
    expect(host!.querySelector("a[href$='/operater/stanje-sustava']")).not.toBeNull();
    await audit();
  });
});

describe("Alarmi i incidenti: radnje", () => {
  it("potvrda: šalje alarmId, pa ponovno čita i javlja uspjeh", async () => {
    let acked = false;
    const calls = stub({
      "GET /alarms": () => Response.json({ alarms: [acked ? { ...alarm, acknowledgedAt: "2026-12-01T09:30:00.000Z", acknowledgedBy: INC } : alarm], truncated: false }),
      "GET /incidents": () => Response.json({ incidents: [], journal: [], truncated: false }),
      "POST /alarms/acknowledgments": (body) => { expect(body).toEqual({ alarmId: ID }); acked = true; return Response.json({ alarmId: ID, acknowledgedAt: "2026-12-01T09:30:00.000Z", acknowledgedBy: INC, changed: true }); },
    });
    await mount();
    await click(button(t.alarm.acknowledge));
    expect(calls.some((c) => c.startsWith("POST"))).toBe(false);
    expect(host!.querySelector("dialog")!.textContent).toContain(t.kinds.ready_database);
    await click(button(t.alarm.confirmConfirm));
    expect(document.activeElement?.textContent).toBe(t.status.acknowledged);
    expect(host!.textContent).toContain(t.status.acknowledged);
    expect(button(t.alarm.acknowledge)).toBeUndefined();
    expect(calls.filter((c) => c === "GET /alarms")).toHaveLength(2);
  });

  it("alarm koji je već bio potvrđen kaže se tako, a odgovor o drugom alarmu nije potvrda", async () => {
    let first = true;
    stub({ ...reads([alarm], []), "POST /alarms/acknowledgments": () => {
      const alarmId = first ? "00000000-0000-4000-8000-000000000009" : ID;
      first = false;
      return Response.json({ alarmId, acknowledgedAt: "2026-12-01T09:30:00.000Z", acknowledgedBy: INC, changed: false });
    } });
    await mount();
    await click(button(t.alarm.acknowledge));
    await click(button(t.alarm.confirmConfirm));
    expect(document.activeElement?.getAttribute("role")).toBe("alert");
    expect(document.activeElement?.textContent).toContain(actionTexts.unconfirmed);
    await click(button(t.alarm.acknowledge));
    await click(button(t.alarm.confirmConfirm));
    expect(document.activeElement?.textContent).toBe("Alarm je već bio potvrđen.");
    // A success is a status, never an alert.
    expect(document.activeElement?.getAttribute("role")).toBeNull();
    expect(document.activeElement?.querySelector("[role='status']")).not.toBeNull();
  });

  it("potvrda alarma ne briše započetu bilješku o incidentu", async () => {
    const other = { ...alarm, alarmId: "00000000-0000-4000-8000-000000000002", kind: "ready_storage" };
    stub({ ...reads([alarm, other], []), "POST /alarms/acknowledgments": () => Response.json({ alarmId: ID, acknowledgedAt: "2026-12-01T09:30:00.000Z", acknowledgedBy: INC, changed: true }) });
    await mount();
    await click(button(t.alarm.openIncident));
    await type(host!.querySelector("textarea")!, "Započeta bilješka");
    await click(button(t.alarm.acknowledge));
    await click(button(t.alarm.confirmConfirm));
    expect(host!.querySelector("textarea")!.value).toBe("Započeta bilješka");
  });

  it("incident prikazuje vrstu svog alarma", async () => {
    stub(reads([alarm], [incident]));
    await mount();
    expect(host!.querySelector("[data-e2='incident'] h3")!.textContent).toContain(t.kinds.ready_database);
  });

  it("odbijena potvrda (403) se ne prikazuje kao spremljena", async () => {
    stub({ ...reads([alarm], []), "POST /alarms/acknowledgments": () => Response.json({ error: "forbidden" }, { status: 403 }) });
    await mount();
    await click(button(t.alarm.acknowledge));
    await click(button(t.alarm.confirmConfirm));
    expect(host!.textContent).toContain(actionTexts.refused.denied);
    expect(host!.textContent).not.toContain(t.status.acknowledged);
    expect(host!.querySelector("dialog")!.textContent).toContain(actionTexts.refused.denied);
    expect(button(t.alarm.acknowledge)).toBeDefined();
  });

  it("odustajanje od potvrde ne šalje ništa", async () => {
    const calls = stub(reads([alarm], []));
    await mount();
    await click(button(t.alarm.acknowledge));
    await audit();
    await click(button("Odustani"));
    expect(host!.querySelector("dialog")).toBeNull();
    expect(calls.some((c) => c.startsWith("POST"))).toBe(false);
  });

  it("potvrđeno, a popis se ne može ponovno učitati: ishod i započeta bilješka ostaju", async () => {
    const other = { ...alarm, alarmId: "00000000-0000-4000-8000-000000000002", kind: "ready_storage" };
    let lists = 0;
    stub({
      ...reads([alarm, other], []),
      "GET /alarms": () => (++lists === 2 ? Response.json({ error: "unavailable" }, { status: 503 }) : Response.json({ alarms: [alarm, other], truncated: false })),
      "POST /alarms/acknowledgments": () => Response.json({ alarmId: ID, acknowledgedAt: "2026-12-01T09:30:00.000Z", acknowledgedBy: INC, changed: true }),
    });
    await mount();
    await click(button(t.alarm.openIncident));
    await type(host!.querySelector("textarea")!, "Započeta bilješka");
    await click(button(t.alarm.acknowledge));
    await click(button(t.alarm.confirmConfirm));
    expect(lists).toBe(2);
    expect(document.activeElement?.textContent).toBe(t.status.acknowledged);
    expect(host!.querySelector("textarea")!.value).toBe("Započeta bilješka");
    expect(host!.textContent).toContain(actionTexts.stale);
    await click(button("Osvježi prikaz"));
    expect(host!.textContent).not.toContain(actionTexts.stale);
    expect(host!.querySelector("textarea")!.value).toBe("Započeta bilješka");
  });

  it("obavljena radnja se ne nudi ponovno dok popis nije osvježen, a druga radnja istog alarma ostaje", async () => {
    let lists = 0;
    let opened = 0;
    stub({
      ...reads([alarm], []),
      "GET /alarms": () => (++lists > 1 ? Response.json({ error: "unavailable" }, { status: 503 }) : Response.json({ alarms: [alarm], truncated: false })),
      "POST /alarms/acknowledgments": () => Response.json({ alarmId: ID, acknowledgedAt: "2026-12-01T09:30:00.000Z", acknowledgedBy: INC, changed: true }),
      "POST /incidents": () => { opened += 1; return Response.json(incident); },
    });
    await mount();
    const row = () => host!.querySelector('[data-e2="alarm"]')!.textContent;
    await click(button(t.alarm.acknowledge));
    await click(button(t.alarm.confirmConfirm));
    expect(row()).not.toContain(t.alarm.acknowledge);
    expect(row()).toContain(t.alarm.openIncident);
    await click(button(t.alarm.openIncident));
    await type(host!.querySelector("textarea")!, "Ogledna bilješka");
    await click(button(t.form.submitOpen));
    expect(opened).toBe(1);
    expect(row()).not.toContain(t.alarm.openIncident);
  });

  it("503 pri otvaranju incidenta: ishod je nepoznat, bilješka ostaje, popis se odmah ponovno čita", async () => {
    const calls = stub({ ...reads([alarm], []), "POST /incidents": () => Response.json({ error: "unavailable" }, { status: 503 }) });
    await mount();
    await click(button(t.alarm.openIncident));
    await type(host!.querySelector("textarea")!, "Ogledna bilješka");
    await click(button(t.form.submitOpen));
    expect(document.activeElement?.textContent).toContain(actionTexts.unconfirmed);
    expect(host!.textContent).not.toContain("Ništa nije");
    expect(host!.textContent).not.toContain(t.status.incidentOpened);
    expect(calls.filter((c) => c === "GET /alarms")).toHaveLength(2);
    expect(host!.querySelector("textarea")!.value).toBe("Ogledna bilješka");
  });

  it("503 pri potvrdi alarma: dijalog se zatvara, poruka je u fokusu i popis se odmah ponovno čita", async () => {
    const calls = stub({ ...reads([alarm], []), "POST /alarms/acknowledgments": () => Response.json({ error: "unavailable" }, { status: 503 }) });
    await mount();
    await click(button(t.alarm.acknowledge));
    await click(button(t.alarm.confirmConfirm));
    expect(host!.querySelector("dialog")).toBeNull();
    expect(document.activeElement?.textContent).toContain(actionTexts.unconfirmed);
    expect(host!.textContent).not.toContain(t.status.acknowledged);
    expect(calls.filter((c) => c === "GET /alarms")).toHaveLength(2);
    // Nothing was confirmed, so the refreshed row still offers the action.
    expect(button(t.alarm.acknowledge)).toBeDefined();
  });

  it("403 zbog drugog koraka ne tvrdi da operater nema pravo, a bilješka ostaje", async () => {
    stub({ ...reads([alarm], []), "POST /incidents": () => Response.json({ error: "forbidden", reason: "second_factor_required" }, { status: 403 }) });
    await mount();
    await click(button(t.alarm.openIncident));
    await type(host!.querySelector("textarea")!, "Bilješka uz drugi korak");
    await click(button(t.form.submitOpen));
    expect(host!.textContent).toContain(actionTexts.refused.secondFactor);
    expect(host!.textContent).not.toContain("Nemate pravo");
    expect(host!.querySelector("textarea")!.value).toBe("Bilješka uz drugi korak");
  });

  it("zapisano, osvježavanje padne, nova bilješka, 409, osvježavanje uspije: nova bilješka ostaje", async () => {
    let lists = 0;
    let writes = 0;
    stub({
      ...reads([alarm], [incident]),
      "GET /alarms": () => (++lists === 2 ? Response.json({ error: "unavailable" }, { status: 503 }) : Response.json({ alarms: [alarm], truncated: false })),
      "POST /incidents/updates": () => (++writes === 1 ? Response.json(incident) : Response.json({ error: "conflict" }, { status: 409 })),
    });
    await mount();
    await click(button(t.incidents.update));
    await type(host!.querySelector("textarea")!, "Prva bilješka");
    await click(button(t.form.submitUpdate));
    expect(host!.querySelector("textarea")).toBeNull();
    expect(host!.textContent).toContain(actionTexts.stale);
    await click(button(t.incidents.update));
    await type(host!.querySelector("textarea")!, "Druga bilješka");
    await click(button(t.form.submitUpdate));
    expect(lists).toBe(3);
    expect(host!.textContent).not.toContain(actionTexts.stale);
    expect(host!.textContent).toContain(actionTexts.refused.changed);
    expect(host!.querySelector("textarea")!.value).toBe("Druga bilješka");
  });

  it("otvaranje incidenta: bilješka je obavezna, tek onda ide na poslužitelj", async () => {
    let sent: unknown = null;
    stub({ ...reads([alarm], []), "POST /incidents": (body) => { sent = body; return Response.json(incident); } });
    await mount();
    await click(button(t.alarm.openIncident));
    await click(button(t.form.submitOpen));
    expect(sent).toBeNull();
    expect(host!.textContent).toContain(t.form.noteRequired);
    const [note, message] = [...host!.querySelectorAll("textarea")];
    await type(note!, "Ogledna bilješka");
    await type(message!, "Poruka ustanovama");
    await audit();
    await click(button(t.form.submitOpen));
    expect(sent).toEqual({ institutionId: null, alarmId: ID, state: "investigating", note: "Ogledna bilješka", publicMessage: "Poruka ustanovama", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) });
    expect(host!.textContent).toContain(t.status.incidentOpened);
  });

  it("izmjena incidenta: odbijanje poslužitelja (422) ostavlja obrazac i javlja grešku", async () => {
    stub({ ...reads([alarm], [incident], [entry]), "POST /incidents/updates": () => Response.json({ error: "invalid_input" }, { status: 422 }) });
    await mount();
    await click(button(t.incidents.update));
    const [note] = [...host!.querySelectorAll("textarea")];
    await type(note!, "Nova bilješka");
    await click(button(t.form.submitUpdate));
    expect(host!.textContent).toContain(t.status.invalid);
    expect(host!.querySelector("[data-e2='alarm-form']")).not.toBeNull();
  });

  it("dok se incident zapisuje bilješka i odustajanje su zaključani, a nakon odbijanja bilješka ostaje i opet je otvorena", async () => {
    let answer!: (response: Response) => void;
    const held = new Promise<Response>((done) => { answer = done; });
    const calls = stub({ ...reads([alarm], []), "POST /incidents": () => held });
    await mount();
    await click(button(t.alarm.openIncident));
    await type(host!.querySelector("textarea")!, "Ogledna bilješka");
    const controls = () => [...host!.querySelectorAll<HTMLTextAreaElement | HTMLSelectElement>("form textarea, form select")];
    expect(controls().length).toBeGreaterThan(0);
    await click(button(t.form.submitOpen));
    expect(controls().filter((el) => !el.disabled)).toEqual([]);
    expect(button(t.form.cancel).disabled).toBe(true);
    expect(calls.filter((c) => c === "POST /incidents")).toHaveLength(1);
    await act(async () => { answer(Response.json({ error: "forbidden" }, { status: 403 })); });
    await act(async () => { await new Promise((done) => setTimeout(done, 0)); });
    expect(controls().filter((el) => el.disabled)).toEqual([]);
    expect(host!.querySelector("textarea")!.value).toBe("Ogledna bilješka");
  });

  it("spremljena izmjena pokazuje stanje koje je poslužitelj vratio i kad ponovno čitanje još traje", async () => {
    let written = false;
    const list = reads([alarm], [incident], [entry]);
    stub({
      ...list,
      "GET /incidents": (body) => (written ? new Promise<Response>(() => {}) : list["GET /incidents"]!(body)),
      "POST /incidents/updates": () => { written = true; return Response.json({ ...incident, state: "monitoring", publicMessage: "Pratimo.", updatedAt: "2026-12-01T10:00:00.000Z" }); },
    });
    await mount();
    await click(button(t.incidents.update));
    await type(host!.querySelectorAll("textarea")[0]!, "Nova bilješka");
    const state = host!.querySelector<HTMLSelectElement>("form select")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(state, "monitoring");
      state.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await click(button(t.form.submitUpdate));
    expect(host!.textContent).toContain(t.status.incidentUpdated);
    const shown = host!.querySelectorAll("[data-e2='incident']");
    expect(shown).toHaveLength(1);
    expect(shown[0]!.textContent).toContain(t.states.monitoring);
    expect(shown[0]!.textContent).toContain("Pratimo.");
  });

  it("odbijanje (403) nakon izgubljenog odgovora ne kaže da ništa nije zapisano", async () => {
    let status = 503;
    stub({ ...reads([alarm], [incident], [entry]), "POST /incidents/updates": () => Response.json({ error: "forbidden" }, { status }) });
    await mount();
    await click(button(t.incidents.update));
    await type(host!.querySelectorAll("textarea")[0]!, "Izgubljena bilješka");
    await click(button(t.form.submitUpdate));
    expect(host!.textContent).toContain(actionTexts.unconfirmed);
    status = 403;
    await click(button(t.form.submitUpdate));
    expect(host!.textContent).toContain(actionTexts.afterUnknown.denied);
    expect(host!.textContent).not.toContain(actionTexts.refused.denied);
    expect(host!.querySelector("[data-e2='alarm-form']")).not.toBeNull();
  });
});
