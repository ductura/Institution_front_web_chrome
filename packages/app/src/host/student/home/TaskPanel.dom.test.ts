// @vitest-environment jsdom
// The chosen task: the instructions read once and only for the shown task (POKRET-M04), the words, the student's own
// steps (FUN-MOJ-PLAN, STU-PLAN-WEB) kept on the server, the revision and the request for a longer deadline.
import { act, createElement as h } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { StudentNoticeRead } from "../../../../../../src/client/student-notice.ts";

const read = vi.hoisted(() => vi.fn());
vi.mock("../../../../../../src/client/student-notice.ts", () => ({ readStudentNotice: read }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("../../shell/pins/PinButton", () => ({ PinButton: ({ href }: { href: string }) => h("i", { "data-pin": href }) }));
vi.mock("../courses/extension-request/RequestPanel", () => ({ default: (props: { assignmentId: string; kind: string; dueAt: string }) => h("i", { "data-request": props.kind, "data-id": props.assignmentId, "data-due": props.dueAt }) }));
vi.mock("./Guide", () => ({ Guide: () => null }));
import { button, clean, key, mountDesk, mountNode, NOW, panelOf, press, rowOf, task, type, uuid } from "./task-desk.test-support";
import { forgetDetails } from "./details";
import { installFakePlanServer, settlePlans, type FakePlanServer } from "./plan-fake.test-support";
import { setPlanClient } from "./plan-store";
import { TaskPanel } from "./TaskPanel";
import type { TaskRow } from "./model";

const reader = { text: async () => null, cover: async () => null };
const available = (more: object = {}) => ({ kind: "available", view: { instructions: "Opišite istraživanje.", wordMin: 1500, wordMax: 2000, aiPolicy: "partially_allowed", ...more }, readAt: null }) as unknown as StudentNoticeRead;
let server: FakePlanServer;
beforeEach(() => { server = installFakePlanServer(); forgetDetails(); read.mockReset().mockResolvedValue(available()); });
afterEach(() => { clean(); setPlanClient(null); vi.restoreAllMocks(); });
const settle = () => act(async () => { await settlePlans(); });
async function open(row: TaskRow) {
  const { host } = await mountNode(h(TaskPanel, { row, slot: 0, now: NOW, base: "/aplikacija", reader }));
  await settle();
  return host;
}
const facts = (host: HTMLElement) => [...host.querySelectorAll("dl dt")].map((dt) => [dt.textContent, dt.nextElementSibling!.textContent]);
const request = (host: HTMLElement) => host.querySelector<HTMLElement>("[data-request]")?.dataset;

describe("the teacher's instructions (M04)", () => {
  it("are read once for a task, only when it is shown, and a late answer stays with its own task", async () => {
    const waiting: ((value: StudentNoticeRead) => void)[] = [];
    read.mockImplementation(() => new Promise((resolve) => waiting.push(resolve)));
    const { host } = await mountDesk([task(1, "zadatak", 3, "Prvi"), task(2, "zadatak", 9, "Drugi")]);
    expect(read.mock.calls).toEqual([[uuid(1)]]);
    await press(rowOf(host, "Drugi"));
    await press(rowOf(host, "Prvi"));
    await press(rowOf(host, "Drugi"));
    expect(read.mock.calls).toEqual([[uuid(1)], [uuid(2)]]);
    expect(panelOf(host)!.textContent).toContain("Učitavanje uputa");
    await act(async () => { waiting[0]!(available({ instructions: "Upute prvog." })); });
    expect(panelOf(host)!.textContent).not.toContain("Upute prvog.");
    await act(async () => { waiting[1]!(available({ instructions: "Upute drugog." })); });
    expect(panelOf(host)!.textContent).toContain("Upute drugog.");
    await press(rowOf(host, "Prvi"));
    expect(panelOf(host)!.textContent).toContain("Upute prvog.");
    expect(read).toHaveBeenCalledTimes(2);
  });
  it("say the range, the rule on AI and the mentor, and nothing the read did not give", async () => {
    read.mockResolvedValue(available({ mentorName: "Ogledna Mentorica" }));
    expect(facts(await open(task(1, "rad", 3, "A", { feedback: "new" })))).toEqual([
      ["Opseg", "1.500 do 2.000 riječi"], ["AI pomoć", "djelomično dopuštena"], ["Mentor", "Ogledna Mentorica"], ["Komentari", "ima novih"]]);
    forgetDetails();
    read.mockResolvedValue(available({ wordMin: null, wordMax: null, aiPolicy: "not_a_rule", instructions: "  " }));
    const host = await open(task(1, "zadatak", 3, "A", { feedback: "none" }));
    expect(facts(host)).toEqual([]);
    expect(host.textContent).toContain("Nastavnik nije upisao upute.");
  });
  it("are asked again after a failed read, without losing an unfinished step", async () => {
    read.mockRejectedValueOnce(new Error("offline"));
    const host = await open(task(1, "rad", 3, "A"));
    expect(host.querySelector('[role="alert"]')?.textContent).toBe("Upute trenutačno nisu dostupne.");
    await press(button(host, "Dodaj korake"));
    await type(host.querySelector<HTMLInputElement>('input[type="text"]')!, "Moja bilješka");
    await press(button(host, "Pokušaj ponovno"));
    expect(read).toHaveBeenCalledTimes(2);
    expect(host.textContent).toContain("Opišite istraživanje.");
    expect(host.querySelector<HTMLInputElement>('input[type="text"]')!.value).toBe("Moja bilješka");
  });
  it("show their first lines, and the whole of them in a window that closes (STE-ZAD-1)", async () => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
    const host = await open(task(1, "zadatak", 3, "A"));
    expect(host.querySelector("p[data-short]")).not.toBeNull();
    expect(host.querySelector("dialog[open]")).toBeNull();
    await press(button(host, "Otvori upute"));
    const window_ = host.querySelector("dialog[open]")!;
    expect(window_.textContent).toContain("Upute: A");
    expect(window_.textContent).toContain("Opišite istraživanje.");
    expect(window_.textContent).toContain("1.500");
    await press(button(window_, "Zatvori"));
    expect(host.querySelector("dialog[open]")).toBeNull();
  });
  it("offer no window while there is nothing to read", async () => {
    read.mockResolvedValue(available({ instructions: "" }));
    const host = await open(task(1, "zadatak", 3, "A"));
    expect(host.textContent).toContain("Nastavnik nije upisao upute.");
    expect(button(host, "Otvori upute")).toBeUndefined();
  });
});

describe("the deadline and the state", () => {
  const when = (host: HTMLElement) => host.querySelector("h2")!.parentElement!.nextElementSibling!.textContent;
  it("counts days, then hours, and never says a time for a deadline that is not one", async () => {
    expect(when(await open(task(1, "rad", 5, "A")))).toBe("Još 5 danasubota, 7. 3. u 10:00");
    expect(when(await open(task(1, "rad", 0.1, "A")))).toMatch(/^Još 2 h 24 min/);
    expect(when(await open(task(1, "rad", -1, "A")))).toMatch(/^Rok je prošao/);
    expect(when(await open(task(1, "rad", 1, "A", { dueAt: "" })))).toBe("Bez roka");
    expect(when(await open(task(1, "rad", 5, "A", { extended: true })))).toContain("produljeni rok, subota");
  });
  it("says the time of the submission as the server has it, and no time while it is not known", async () => {
    // 23:30 UTC is already the next day in Zagreb.
    expect(when(await open(task(1, "predano", -5, "A", { submitted: { submittedAt: "2099-02-20T23:30:00Z", afterDeadline: true } })))).toBe("Predano21. 2. u 00:30 nakon roka");
    expect(when(await open(task(1, "predano", -5, "A", { submitted: null })))).toBe("Predano");
  });
  it("tells the original deadline and the history of an extension", async () => {
    const extension = { previousDueAt: "2099-02-20T10:00:00Z", scope: "one" as const, reasonId: null };
    const host = await open(task(1, "rad", 5, "A", { extended: true, originalDueAt: "2099-02-20T10:00:00Z", extension }));
    expect(host.textContent).toContain("Izvorni rok je prošao 20. veljače 2099.");
    expect(host.textContent).toContain("Prethodni rok: 20. veljače 2099. u 11:00. Vrijedi za samo Vas.");
  });
  it("shows the words toward the goal, only when they are known", async () => {
    const host = await open(task(1, "rad", 5, "A", { words: 750, editedAt: "2099-03-01T20:14:00Z" }));
    expect(host.textContent).toContain("750 od najmanje 1.500 riječi");
    expect(host.querySelector("[data-appearance-element=task-progress]")?.textContent).toContain("750");
    expect(host.querySelector("[data-appearance-element=task-deadline]")?.textContent).toContain("Još 5 dana");
    expect(host.textContent).toContain("Zadnje pisanje jučer u 21:14");
    expect(host.querySelector<HTMLElement>('[aria-hidden="true"] > i[style]')!.style.width).toBe("50%");
    const quiet = await open(task(2, "rad", 5, "B"));
    expect(quiet.textContent).toContain("Rad je započet, nije predan");
    expect(quiet.textContent).not.toContain("od najmanje");
    expect(quiet.querySelector("i[style]")).toBeNull();
  });
  it("says that the state is not known instead of a start or a delay (DIZ-ZADACI-STATUS)", async () => {
    const host = await open(task(1, "zadatak", -5, "A", { unknown: true }));
    expect(host.textContent).toContain("Stanje rada trenutno nije poznato");
    expect(host.textContent).not.toContain("Rad još nije započet");
    expect(host.querySelector('a[aria-label="Otvori zadatak: A"]')).not.toBeNull();
  });
});

describe("a returned work", () => {
  const revision = { dueAt: "2099-03-07T09:00:00Z", createdAt: "2099-03-01T13:00:00Z", comment: "Dopunite izvore." };
  const back = task(1, "rad", 5, "A", { revision, submitted: { submittedAt: "2099-02-20T12:00:00Z", afterDeadline: false } });
  it("leads to the revision with the teacher's words on the sheet and the earlier receipt under it", async () => {
    const host = await open(back);
    expect(host.querySelector('a[aria-label="Nastavi doradu: A"]')!.getAttribute("href")).toBe(`/aplikacija/student/radni-prostor/${uuid(1)}`);
    expect(host.querySelector('a[aria-label="Prethodna predaja: A"]')!.getAttribute("href")).toBe(`/aplikacija/student/radni-prostor/${uuid(1)}/predaja/potvrda`);
    expect(host.textContent).toContain("rok za doradu, subota, 7. 3. u 10:00");
    expect(host.textContent).toContain("Dopunite izvore.");
    // An extension of the assignment's own deadline is not asked for here.
    expect(request(host)).toBeUndefined();
  });
  it("names no deadline when the teacher set none", async () => {
    const host = await open({ ...back, dueAt: "", revision: { ...revision, dueAt: null } });
    expect(host.textContent).toContain("Bez rokavraćeno na doradu");
    expect(host.textContent).not.toContain("rok za doradu");
  });
});

describe("the request to the teacher (NF-S-PRODULJ-WEB, ARH-E1)", () => {
  it("is for a longer deadline before it passes and for a late submission after it, whatever the state", async () => {
    for (const kind of ["zadatak", "rad"] as const) {
      const row = task(1, kind, 5, "A");
      expect({ ...request(await open(row)) }).toEqual({ request: "extension", id: row.id, due: row.dueAt });
    }
    for (const more of [{}, { unknown: true as const }]) expect(request(await open(task(1, "rad", -5, "A", more)))?.request).toBe("late_exception");
  });
  it("is not offered for a submitted work", async () => {
    expect(request(await open(task(1, "predano", -5, "A")))).toBeUndefined();
  });
});

describe("the student's own steps", () => {
  const saved = () => server.steps(uuid(1));
  const seed = (...steps: { id: string; text: string; done: boolean; day?: string }[]) => server.seed(uuid(1), steps);
  const submit = (host: HTMLElement) => act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); await settlePlans(); });
  const tap = async (el: Element) => { await press(el); await settle(); };
  const input = (host: HTMLElement) => host.querySelector<HTMLInputElement>('input[type="text"]')!;
  const said = (host: HTMLElement) => [...host.querySelectorAll('p[role="status"]')].at(-1)?.textContent;

  it("are ticked and unticked in place", async () => {
    seed({ id: "s1", text: "Pročitati upute", done: true }, { id: "s2", text: "Napisati uvod", done: false });
    const host = await open(task(1, "rad", 5, "A"));
    const boxes = [...host.querySelectorAll('[role="checkbox"]')];
    expect(boxes.map((box) => [box.textContent, box.getAttribute("aria-checked")])).toEqual([["Pročitati upute", "true"], ["Napisati uvod", "false"]]);
    await tap(boxes[1]!);
    expect(saved().map((step) => step.done)).toEqual([true, true]);
    await tap(boxes[1]!);
    expect(saved().map((step) => step.done)).toEqual([true, false]);
  });
  it("show their progress in the list too", async () => {
    seed({ id: "s1", text: "Prvi", done: true }, { id: "s2", text: "Drugi", done: false });
    const { host } = await mountDesk([task(1, "rad", 5, "A")]);
    await settle();
    expect(rowOf(host, "A").querySelector('[role="img"]')!.getAttribute("aria-label")).toBe("Gotovo koraka: 1 od 2");
  });
  it("are added, given a day and removed under one button, with the focus in the field", async () => {
    const host = await open(task(1, "zadatak", 5, "A"));
    expect(host.textContent).toContain("Još nema koraka.");
    await tap(button(host, "Dodaj korake"));
    expect(document.activeElement).toBe(input(host));
    expect(input(host).getAttribute("enterkeyhint")).toBe("done");
    await type(input(host), "   ");
    expect(host.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true);
    await type(input(host), "  Prvi korak  ");
    await submit(host);
    expect(saved().map((step) => step.text)).toEqual(["Prvi korak"]);
    expect(input(host).value).toBe("");
    expect(document.activeElement).toBe(input(host));
    await tap(host.querySelector('input[type="checkbox"]')!);
    expect(saved()[0]?.done).toBe(true);
    await tap(button(host, "Ukloni korak: Prvi korak"));
    expect(saved()).toEqual([]);
    expect(document.activeElement).toBe(input(host));
  });
  it("keep unfinished text when the editing is closed, until it is added", async () => {
    const host = await open(task(1, "rad", 5, "A"));
    await tap(button(host, "Dodaj korake"));
    await type(input(host), "Provjeriti izvore");
    await tap(button(host, "Gotovo"));
    expect(input(host)).toBeNull();
    expect(saved()).toHaveLength(0);
    await tap(button(host, "Dodaj korake"));
    expect(input(host).value).toBe("Provjeriti izvore");
    await submit(host);
    expect(saved().map((step) => step.text)).toEqual(["Provjeriti izvore"]);
    expect(await key(input(host), "Escape")).toBe(false);
  });
  it("follow another tab and are never written over it (the server answers 409)", async () => {
    seed({ id: "s1", text: "Prvi", done: false });
    const host = await open(task(1, "rad", 5, "A"));
    seed({ id: "s1", text: "Prvi", done: false }, { id: "s2", text: "Drugi", done: false });
    await act(async () => { window.dispatchEvent(new Event("focus")); await settlePlans(); });
    expect(host.querySelectorAll('[role="checkbox"]')).toHaveLength(2);
    seed({ id: "s1", text: "Prvi", done: false }, { id: "s2", text: "Drugi", done: false }, { id: "s3", text: "Iz druge kartice", done: false });
    await tap(host.querySelector('[role="checkbox"]')!);
    expect(saved().map((step) => [step.text, step.done])).toEqual([["Prvi", true], ["Drugi", false], ["Iz druge kartice", false]]);
  });
  it("say that a change is not saved, until one is", async () => {
    seed({ id: "s1", text: "Lektura", done: false });
    const host = await open(task(1, "rad", 5, "A"));
    server.fail("put", 503);
    await tap(host.querySelector('[role="checkbox"]')!);
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("Promjene plana nisu spremljene na poslužitelju i vrijede samo dok je stranica otvorena");
    expect(saved()[0]?.done).toBe(false);
    await tap(button(host, "Uredi korake"));
    expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1);
    expect(host.textContent).not.toContain("spremaju se uz Vaš račun");
    await tap(host.querySelector('input[type="checkbox"]')!);
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(host.textContent).toContain("spremaju se uz Vaš račun");
  });
  it("take the suggested plan back from the deadline once, after the student's own", async () => {
    seed({ id: "s1", text: "Pročitati upute", done: true });
    server.suggest(uuid(1), { status: "planned", wordGoal: 1500, today: "2099-03-02", deadlineDay: "2099-03-04", steps: [{ day: "2099-03-03", words: 750 }, { day: "2099-03-04", words: 1500 }] });
    const host = await open(task(1, "zadatak", 5, "A"));
    await tap(button(host, "Uredi korake"));
    await tap(button(host, "Predloži korake do roka"));
    expect(saved()).toEqual([
      { id: "s1", text: "Pročitati upute", done: true },
      { id: "s2", text: "Doći do 750 riječi", done: false, day: "2099-03-03" },
      { id: "s3", text: "Doći do 1500 riječi", done: false, day: "2099-03-04" },
    ]);
    expect(said(host)).toBe("Predloženi koraci dodani su na kraj plana. Plan ne mijenja rok.");
    await tap(button(host, "Predloži korake do roka"));
    expect(saved()).toHaveLength(3);
    expect(said(host)).toBe("Predloženi koraci već su u planu.");
  });
  it("say why there is no suggested plan", async () => {
    server.suggest(uuid(1), { status: "no_goal", today: "2099-03-02", deadlineDay: "2099-03-04" });
    const host = await open(task(1, "zadatak", 5, "A"));
    await tap(button(host, "Dodaj korake"));
    await tap(button(host, "Predloži korake do roka"));
    expect(said(host)).toBe("Zadatak nema zadan broj riječi, pa nema prijedloga koraka.");
    expect(saved()).toEqual([]);
  });
  it("plan a day in the shared calendar, keep it on Escape and clear it only on request", async () => {
    seed({ id: "s1", text: "Lektura", done: false, day: "2028-02-28" });
    const host = await open(task(1, "rad", 5, "A"));
    await tap(button(host, "Uredi korake"));
    const opener = () => host.querySelector<HTMLButtonElement>('button[aria-label^="Dan rada za korak: Lektura"]')!;
    const grid = () => host.querySelector<HTMLElement>('[role="dialog"][aria-label="Dan rada za korak: Lektura"]');
    expect(opener().getAttribute("aria-label")).toBe("Dan rada za korak: Lektura, 28. veljače 2028.");
    await tap(opener());
    await tap(grid()!.querySelector<HTMLButtonElement>('[data-day="2028-02-29"]')!);
    expect(saved()[0]?.day).toBe("2028-02-29");
    expect(grid()).toBeNull();
    await tap(opener());
    grid()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await settle();
    expect(grid()).toBeNull();
    expect(saved()[0]?.day).toBe("2028-02-29");
    await tap(opener());
    await tap(button(host, "Ukloni datum"));
    expect(saved()).toEqual([{ id: "s1", text: "Lektura", done: false }]);
    expect(opener().textContent).toBe("Bez datuma");
  });
  it("have no place on a submitted work or an unread notice; a pin has none on the notice", async () => {
    seed({ id: "s1", text: "Korak", done: false });
    for (const kind of ["predano", "obavijest"] as const) {
      const host = await open(task(1, kind, 5, "A"));
      expect(host.textContent).not.toContain("Korak");
      expect(host.querySelector("[data-pin]") === null).toBe(kind === "obavijest");
    }
  });
});
