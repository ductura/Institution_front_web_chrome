// @vitest-environment jsdom
// ARH-D4 in the browser: the courses panel over a stubbed fetch with invented people and answers.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CoursesPanel } from "../InstitutionPanels";
import { handOverCourse } from "./handover";
import { handoverMessages as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; };

const COURSE = "11111111-1111-4111-8111-111111111111";
const ANA = "22222222-2222-4222-8222-222222222222";
const IVO = "33333333-3333-4333-8333-333333333333";
const EVA = "44444444-4444-4444-8444-444444444444";
const PATH = `/api/v1/institution/admin/courses/${COURSE}/handover`;
const ana = { personId: ANA, name: { givenName: "Ana", familyName: "Ogledna" } };
const ivo = { personId: IVO, name: { givenName: "Ivo", familyName: "Primjer" } };
const eva = { personId: EVA, name: { givenName: "Eva", familyName: "Zamišljena" } };
type Person = typeof ana;
const iva = { personId: "55555555-5555-4555-8555-555555555555", name: { givenName: "Iva", familyName: "Čitanka" } };
const unnamed = { personId: "66666666-6666-4666-8666-666666666666", name: null };
const access = (people: { personId: string }[], role: string) => people.map((p) => ({ ...p, role, grantedAt: "2026-10-01T08:00:00.000Z", grantedBy: null }));
const confirmed = (people: Person[]) => ({ pending: [], confirmed: people.map((p) => ({ ...p, confirmedAt: "2026-10-01T08:00:00.000Z", forReview: false })) });
const factor = (over: Record<string, unknown> = {}) => ({ required: true, totp: "active", webauthn: false, confirmed: false, recoveryCodesLeft: 5, locked: false, ...over });
const refusal = (status: number) => Response.json({ error: { code: "refused" } }, { status });

let root: Root | undefined;
let host: HTMLElement;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; root = undefined; sessionStorage.clear(); vi.unstubAllGlobals(); });

type World = { holder: Person | null; team: Person[]; teachers: { personId: string }[] | null; reads: number; lists: number; writes: unknown[] };
/** Mounts the panel over a small server that remembers the holder; `extra` answers first. */
async function mount(over: Partial<World> = {}, extra: (path: string, world: World) => Response | undefined = () => undefined) {
  const world: World = { holder: ana, team: [ana, ivo, eva], teachers: [ana, ivo], reads: 0, lists: 0, writes: [], ...over };
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : new Request(String(input), init);
    const path = new URL(req.url, "http://localhost").pathname;
    const body = await req.text();
    if (path === PATH) world.writes.push(JSON.parse(body));
    const own = extra(path, world);
    if (own !== undefined) return own;
    if (path === PATH) {
      world.holder = ivo;
      world.team = world.team.filter((member) => member !== ana);
      return Response.json({ courseId: COURSE, holderId: IVO, handedOver: true });
    }
    if (path.endsWith("/academic-years")) return Response.json({ years: ["2026/2027"] });
    if (path.endsWith("/institution/teachers")) return Response.json(confirmed([ana, ivo]));
    if (path.endsWith("/institution/access-list")) {
      world.lists += 1;
      return world.teachers === null ? refusal(503) : Response.json({ entries: [...access([eva], "admin"), ...access(world.teachers, "teacher")] });
    }
    if (path.endsWith("/auth/second-factor")) return Response.json(factor({ confirmed: true }));
    if (path.endsWith("/admin/courses")) {
      world.reads += 1;
      return Response.json({ academicYear: "2026/2027", courses: [{ courseId: COURSE, name: "Ogledni seminar", students: 3, holder: world.holder, team: world.team, groups: [] }] });
    }
    return refusal(404);
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(CoursesPanel)); });
  await settle();
  await settle();
  // The team, the groups and their tools open under the chevron of the course.
  await act(async () => { host.querySelector<HTMLButtonElement>('button[aria-label="Tim i grupe, Ogledni seminar"]')!.click(); });
  // Daniel 21. 12.: the form opens on request, and the recorded list of teachers is read only then.
  expect(tool().querySelector("select")).toBeNull();
  expect(world.lists).toBe(0);
  await act(async () => { tool().querySelector<HTMLButtonElement>("button[aria-expanded=false]")!.click(); });
  await settle();
  return world;
}
const tool = () => host.querySelector(`section[aria-label="${t.heading}: Ogledni seminar"]`)!;
const dialog = () => host.querySelector("dialog[open]");
const text = () => host.textContent ?? "";
const button = (label: string, scope: ParentNode) => [...scope.querySelectorAll("button")].find((b) => b.textContent === label && b.closest("dialog:not([open])") === null)!;
const click = async (label: string, scope: ParentNode) => {
  expect(button(label, scope), label).toBeDefined();
  await act(async () => { button(label, scope).dispatchEvent(new MouseEvent("click", { bubbles: true })); });
  await settle();
  await settle();
};
const options = () => [...tool().querySelectorAll("option")].map((o) => o.value).filter((value) => value !== "");
const ask = async () => {
  const select = tool().querySelector("select")!;
  await act(async () => { select.value = IVO; select.dispatchEvent(new Event("change", { bubbles: true })); });
  await click(t.action, tool());
};
const confirm = async () => { await ask(); await click(t.action, dialog()!); };

describe("course handover", () => {
  it("offers every teacher of the institution but the present holder, in the team or not, by surname", async () => {
    const world = await mount({ teachers: [unnamed, ana, ivo, iva] });
    // Eva is in the team and an administrator, yet no teacher in force: the server would refuse.
    expect(options()).toEqual([iva.personId, IVO, unnamed.personId]);
    expect(world.lists).toBe(1);
    expect(button(t.action, tool()).disabled).toBe(true);
  });

  it("says whose membership ends before anything is sent; cancelling sends nothing", async () => {
    const world = await mount();
    await ask();
    const said = dialog()!.textContent;
    expect(said).toContain("Ana Ogledna");
    expect(said).toContain("Ivo Primjer");
    expect(said).toContain("Ana Ogledna Odmah gubi pristup kolegiju, grupama i radovima. Mentorstva ostaju.");
    expect(said).toContain("Ivo Primjer Odmah vidi sve radove kolegija, i one već započete.");
    for (const line of ["Ogledni seminar", t.notified, t.trail]) expect(said).toContain(line);
    // The way back comes first in the order of reading and has the focus.
    expect([...dialog()!.querySelectorAll("button")].map((b) => b.textContent).filter((label) => label === t.cancel || label === t.action)).toEqual([t.cancel, t.action]);
    expect((await axe.run(host, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
    await click(t.cancel, dialog()!);
    expect(dialog()).toBeNull();
    expect(world.writes).toEqual([]);
  });

  it("sends one handover, says it and shows the new holder from a fresh read", async () => {
    const world = await mount();
    await confirm();
    expect(world.writes).toEqual([{ holderId: IVO, expectedHolderId: ANA }]);
    expect(world.reads).toBe(2);
    expect(text()).toContain(t.done.replace("{name}", "Ivo Primjer").replace("{course}", "Ogledni seminar"));
    expect(text()).toContain("Nositelj: Ivo Primjer");
    expect(text()).not.toContain("Ana Ogledna");
  });

  it("says that nothing changed when the person already holds the course", async () => {
    await mount({}, (path) => path === PATH ? Response.json({ courseId: COURSE, holderId: IVO, handedOver: false }) : undefined);
    await confirm();
    expect(text()).toContain("Ništa se nije promijenilo.");
  });

  it("does not say a membership ends when the course has no holder", async () => {
    const world = await mount({ holder: null });
    await ask();
    expect(dialog()!.textContent).toContain(t.previous + t.nobody);
    for (const line of [t.loses, t.notified]) expect(dialog()!.textContent).not.toContain(line);
    for (const line of [t.gains, t.notifiedNew]) expect(dialog()!.textContent).toContain(line);
    await click(t.action, dialog()!);
    expect(world.writes).toEqual([{ holderId: IVO, expectedHolderId: null }]);
  });

  it("reads the recorded list once per page, not at every opening", async () => {
    const world = await mount();
    const toggle = () => act(async () => { tool().querySelector<HTMLButtonElement>("button[aria-expanded]")!.click(); });
    await toggle();
    await toggle();
    await settle();
    expect(options()).toEqual([IVO]);
    expect(world.lists).toBe(1);
  });

  it("tells an unread teacher list from an institution without another teacher, and reads it again when reopened", async () => {
    const world = await mount({ teachers: null });
    expect(tool().textContent).toContain(t.teachersUnavailable);
    world.teachers = [ana, ivo];
    await act(async () => { tool().querySelector<HTMLButtonElement>("button[aria-expanded=true]")!.click(); });
    await act(async () => { tool().querySelector<HTMLButtonElement>("button[aria-expanded=false]")!.click(); });
    await settle();
    expect(options()).toEqual([IVO]);
    act(() => root?.unmount());
    host.remove();
    await mount({ teachers: [ana] });
    expect(tool().textContent).toContain(t.none);
  });

  it.each([[404, t.failed.notFound], [422, t.failed.invalid]])("says a %i and reads the courses again", async (status, line) => {
    const world = await mount({}, (path) => path === PATH ? refusal(status) : undefined);
    await confirm();
    expect(text()).toContain(line);
    expect(text()).toContain("Nositelj: Ana Ogledna");
    expect(world.reads).toBe(2);
  });

  it.each([
    ["the person just sent is a success", ivo, t.done.replace("{name}", "Ivo Primjer")],
    ["somebody else is said, with the new holder in the row", iva, t.failed.changed],
  ])("a 409 whose course now belongs to %s; nothing is sent again", async (_, holder, line) => {
    const world = await mount({}, (path, w) => {
      if (path !== PATH) return undefined;
      w.holder = holder;
      return refusal(409);
    });
    await confirm();
    expect(text()).toContain(line.replace("{course}", "Ogledni seminar"));
    expect(text()).toContain(`Nositelj: ${holder.name.givenName} ${holder.name.familyName}`);
    expect(world.writes).toHaveLength(1);
    expect(dialog()).toBeNull();
  });

  it("leaves a 409 unknown when the course cannot be read again", async () => {
    const world = await mount({}, (path, w) => path === PATH ? refusal(409) : path.endsWith("/admin/courses") && w.writes.length > 0 ? refusal(503) : undefined);
    await confirm();
    expect(dialog()!.textContent).toContain(t.failed.unknown);
    expect(world.writes).toHaveLength(1);
  });

  it.each([
    ["pass", factor({ confirmed: true })], ["code", factor()], ["enrol", factor({ totp: "none" })], ["locked", factor({ locked: true })],
  ] as const)("explains a 403 when the second factor says %s", async (gate, state) => {
    const world = await mount({}, (path) => path === PATH ? refusal(403) : path.endsWith("/auth/second-factor") ? Response.json(state) : undefined);
    await confirm();
    expect(tool().querySelector('[role="alert"]')?.textContent).toBe(t.refused[gate]);
    expect(button(t.byCode, tool()) !== undefined).toBe(gate === "code");
    expect(world.writes).toHaveLength(1);
  });

  it("never repeats an unknown outcome and settles it by reading", async () => {
    const world = await mount({}, (path) => path === PATH ? refusal(500) : undefined);
    await confirm();
    expect(dialog()!.textContent).toContain(t.failed.unknown);
    expect(button(t.action, dialog()!)).toBeUndefined();
    await click(t.check, dialog()!);
    expect(world.writes).toHaveLength(1);
    expect(world.reads).toBe(2);
    expect(dialog()).toBeNull();
  });

  it("sends nothing for an identifier that is not one", async () => {
    const fetch = vi.fn();
    expect(await handOverCourse({ courseId: "kolegij", name: "Ogledni seminar", students: 0, holder: ana, team: [], groups: [] }, "2026/2027", IVO, { fetchImpl: fetch })).toEqual({ kind: "invalid" });
    expect(fetch).not.toHaveBeenCalled();
  });
});
