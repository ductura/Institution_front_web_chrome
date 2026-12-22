// @vitest-environment jsdom
// FUN-KOPIJA-WEB-ADMIN: "Novi kolegij" and "Kolegij za sljedeću godinu" as they run in the browser. Nothing is shown as
// created before the server says so; a created course leads to the list of its own year. Invented data only.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { newCourseMessages as t } from "./messages.hr";
import { CoursesPanel } from "./InstitutionPanels";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const COURSE = "11111111-1111-4111-8111-111111111111";
const GROUP = "22222222-2222-4222-8222-222222222222";
const T1 = "33333333-3333-4333-8333-333333333333";
const T2 = "44444444-4444-4444-8444-444444444444";
const NEW = "66666666-6666-4666-8666-666666666666";
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const refusal = (status: number, code: string) => json(status, { error: code, code, messageKey: `errors.${code}`, status });

let root: Root | null = null;
let host: HTMLElement | null = null;
let calls: { method: string; path: string; search: string; body: unknown }[] = [];
let post: () => Response = () => json(200, { id: NEW, groups: [{ id: GROUP, name: "Grupa A" }] });

const mine = (year: string) => ({ academicYear: year, courses: year === "2026/2027" ? [{
  courseId: COURSE, name: "Ogledni seminar", students: 3, holder: { personId: T1, name: { givenName: "Ana", familyName: "Ogledna" } }, team: [],
  groups: [{ groupId: GROUP, name: "Grupa A", students: 2, teachers: [] }, { groupId: "77777777-7777-4777-8777-777777777777", name: "Grupa B", students: 1, teachers: [] }],
}] : [] });

function server(input: RequestInfo | URL, init?: RequestInit): Response {
  const url = new URL(String(input), "https://ductura.example.invalid");
  const method = init?.method ?? "GET";
  calls.push({ method, path: url.pathname, search: url.search, body: init?.body === undefined ? undefined : JSON.parse(String(init.body)) });
  if (method === "POST") return post();
  if (url.pathname.endsWith("/academic-years")) return json(200, { years: noYears ? [] : created ? ["2027/2028", "2026/2027"] : ["2026/2027"] });
  if (url.pathname.endsWith("/admin/courses")) return json(200, mine(url.searchParams.get("academicYear") ?? ""));
  if (url.pathname.endsWith("/teachers")) {
    return json(200, { pending: [], confirmed: [
      { personId: T1, name: { givenName: "Ana", familyName: "Ogledna" }, confirmedAt: "2026-10-01T08:00:00.000Z", forReview: false },
      { personId: T2, name: { givenName: "Ivo", familyName: "Primjer" }, confirmedAt: "2026-10-02T08:00:00.000Z", forReview: false },
    ] });
  }
  return json(404, {});
}
let created = false;
let noYears = false;

const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const text = () => host!.textContent ?? "";
const writes = () => calls.filter((c) => c.method === "POST");
const buttons = (name: string) => [...document.querySelectorAll("button")].filter((b) => b.textContent === name);
const field = <E extends HTMLElement>(tag: string, label: string, scope: ParentNode = host!) =>
  [...scope.querySelectorAll<E & { labels: NodeListOf<HTMLLabelElement> }>(tag)].find((e) => e.labels?.[0]?.textContent?.startsWith(label))!;

async function type(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function pick(el: HTMLSelectElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("change", { bubbles: true }));
  });
}
async function click(target: HTMLButtonElement) {
  await act(async () => { target.click(); });
  await settle();
}
async function show() {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(CoursesPanel)); });
  await settle();
}
const dialog = () => document.querySelector("dialog")!;
// Daniel 9. 12.: beside courses of the year the form opens with one click on "Novi kolegij".
async function openForm() {
  const toggle = buttons(t.heading)[0]!;
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(buttons(t.submit)).toHaveLength(0);
  await click(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
}

beforeEach(() => {
  calls = []; created = false; noYears = false;
  post = () => { created = true; return json(200, { id: NEW, groups: [{ id: GROUP, name: "Grupa A" }] }); };
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => server(input, init)));
  // jsdom has no modal dialog.
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
});
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null; host = null;
  vi.unstubAllGlobals();
});

describe("Novi kolegij", () => {
  it("checks the fields without a request, then creates the course and reads the year again", async () => {
    await show();
    await openForm();
    await click(buttons(t.submit)[0]!);
    expect(writes()).toEqual([]);
    expect(text()).toContain(t.errors.nameRequired);
    expect(text()).toContain(t.errors.holderRequired);

    await type(field("input", t.name), "Novi ogledni kolegij");
    await pick(field("select", t.holder), T2);
    await type(field("textarea", t.groups), "Grupa 1\nGrupa 2");
    await click(buttons(t.submit)[0]!);

    expect(writes()).toEqual([{ method: "POST", path: "/api/v1/institution/admin/courses", search: "", body: {
      name: "Novi ogledni kolegij", academicYear: "2026/2027", aiPolicy: "prohibited", holderId: T2, groups: ["Grupa 1", "Grupa 2"],
    } }]);
    expect(text()).toContain("Kolegij „Novi ogledni kolegij” je izrađen za akademsku godinu 2026./2027.");
    expect(text()).toContain("Prenesi zadatke u drugi kolegij");
    // The list is read again after the answer.
    expect(calls.filter((c) => c.path.endsWith("/admin/courses") && c.method === "GET")).toHaveLength(2);
  });

  it("says a 409 and keeps the form and what was typed", async () => {
    post = () => refusal(409, "conflict");
    await show();
    await openForm();
    await type(field("input", t.name), "Ogledni seminar");
    await pick(field("select", t.holder), T1);
    await click(buttons(t.submit)[0]!);
    expect(text()).toContain(t.outcome.conflict);
    expect(text()).not.toContain("je izrađen");
    expect(field<HTMLInputElement>("input", t.name).value).toBe("Ogledni seminar");
  });

  it("says a 422, a 403 and an ended sign-in, each with its own line", async () => {
    await show();
    await openForm();
    await type(field("input", t.name), "Ogledni seminar");
    await pick(field("select", t.holder), T1);
    for (const [status, code, line] of [[422, "invalid_input", t.outcome.invalid], [403, "forbidden", t.outcome.forbidden], [401, "unauthorized", t.outcome.unauthorized]] as const) {
      post = () => refusal(status, code);
      await click(buttons(t.submit)[0]!);
      expect(text()).toContain(line);
      expect(text()).not.toContain("je izrađen");
    }
  });
});

describe("ustanova bez akademske godine", () => {
  it("still offers the confirmed teachers, so the first course can be made", async () => {
    noYears = true;
    await show();
    expect(field<HTMLSelectElement>("select", t.holder).options).toHaveLength(3);
    expect(buttons(t.submit)[0]!.disabled).toBe(false);
    // Without courses the form is the page's only work, so no click opens it.
    expect(buttons(t.heading)).toHaveLength(0);
    expect(calls.some((c) => c.path.endsWith("/teachers"))).toBe(true);
  });
});

describe("Kolegij za sljedeću godinu", () => {
  // The action sits with the tools of the course, under its chevron, not in the closed row.
  const openNextYear = async () => {
    expect(buttons(t.nextYear.action)).toHaveLength(0);
    await click(document.querySelector<HTMLButtonElement>('button[aria-label="Tim i grupe, Ogledni seminar"]')!);
    await click(buttons(t.nextYear.action)[0]!);
  };

  it("fills the form from the course, one year on, and creates it with one confirmation", async () => {
    await show();
    await openNextYear();
    expect(dialog().hasAttribute("open")).toBe(true);
    expect(field<HTMLInputElement>("input", t.name, dialog()).value).toBe("Ogledni seminar");
    expect(field<HTMLSelectElement>("select", t.academicYear, dialog()).value).toBe("2027/2028");
    expect(field<HTMLSelectElement>("select", t.holder, dialog()).value).toBe(T1);
    expect(field<HTMLTextAreaElement>("textarea", t.groups, dialog()).value).toBe("Grupa A\nGrupa B");
    expect(writes()).toEqual([]);

    await click([...dialog().querySelectorAll("button")].find((b) => b.textContent === t.submit)!);
    expect(writes()).toEqual([{ method: "POST", path: "/api/v1/institution/admin/courses", search: "", body: {
      name: "Ogledni seminar", academicYear: "2027/2028", aiPolicy: "prohibited", holderId: T1, groups: ["Grupa A", "Grupa B"],
    } }]);
    // The outcome leads to the list of the new year, and the dialog is gone.
    expect(document.querySelector("dialog")).toBeNull();
    expect(text()).toContain("izrađen za akademsku godinu 2027./2028.");
    expect(calls.some((c) => c.method === "GET" && c.search === "?academicYear=2027%2F2028")).toBe(true);
  });

  it("keeps the dialog open and says so on a 409, and closes it without a request on Odustani", async () => {
    post = () => refusal(409, "conflict");
    await show();
    await openNextYear();
    await click([...dialog().querySelectorAll("button")].find((b) => b.textContent === t.submit)!);
    expect(dialog().textContent).toContain(t.outcome.conflict);
    await click([...dialog().querySelectorAll("button")].find((b) => b.textContent === t.nextYear.cancel)!);
    expect(document.querySelector("dialog")).toBeNull();
    expect(writes()).toHaveLength(1);
  });
});
