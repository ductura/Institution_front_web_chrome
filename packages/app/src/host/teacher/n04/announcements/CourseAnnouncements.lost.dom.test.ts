// @vitest-environment jsdom
// S9b: an announcement whose answer was lost is posted once, also when the list read after it already shows it. Invented data only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { api } = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock("../../../../../../../src/client/api", async (original) => ({ ...(await original<object>()), createApi: () => api }));
import type { AnnouncementsReader } from "../../../student/courses/AnnouncementList";
import { announcementOf } from "../../../student/courses/announcements";
import CourseAnnouncements from "./CourseAnnouncements";
import { serverPort } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };
const GROUP = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0e11";
const uuid = (n: number) => `8b9c0d1e-2f3a-4b4c-9d5e-${String(n).padStart(12, "0")}`;
type Row = { announcementId: string; groupId: string | null; title: string; body: string; authorId: string; correctsId: null; createdAt: string };

let courses = 100;
let courseId = "";
let stored: Row[] = [];
/** Loses the next answer: after the post was kept, or before it reached the server. */
let lose: "after" | "before" | null = null;
let hold: Promise<void> | null = null;
let root: Root | undefined;
let host: HTMLElement;

beforeEach(() => {
  courseId = uuid(courses++);
  stored = [];
  lose = null;
  hold = null;
  const byKey = new Map<string, Row>();
  api.mockReset().mockImplementation(async (route: string, input: { body?: { title: string; body: string; groupId?: string; requestKey: string } }) => {
    if (route === "institution.course-groups.get") return { ok: true, status: 200, body: { groups: [{ id: GROUP, name: "Grupa A" }] } };
    if (route !== "teacher.course-announcements.post") throw new Error(`unexpected route ${route}`);
    const { requestKey, title, body, groupId } = input.body!;
    const lost = lose;
    lose = null;
    if (lost === "before") return { ok: false, status: 503, error: "unavailable" };
    const row = byKey.get(requestKey) ?? { announcementId: uuid(stored.length + 1), groupId: groupId ?? null, title, body, authorId: uuid(99), correctsId: null, createdAt: "2026-12-01T09:00:00.000Z" };
    if (!byKey.has(requestKey)) { byKey.set(requestKey, row); stored.push(row); }
    return lost === "after" ? { ok: false, status: 503, error: "unavailable" } : { ok: true, status: 201, body: { announcement: row } };
  });
});
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

const read = (async () => {
  if (hold) await hold;
  return { kind: "ready", page: { announcements: stored.map((row) => announcementOf(row)!), nextBefore: null } };
}) as unknown as AnnouncementsReader;

async function mount(groupName?: string) {
  host = document.createElement("main");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(h(CourseAnnouncements, { courseId, port: serverPort, read, ...(groupName === undefined ? {} : { groupName }) })); });
}
const button = (name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === name) as HTMLButtonElement | undefined;
const press = (name: string) => act(async () => { button(name)!.click(); });
const field = (label: string) => document.getElementById([...host.querySelectorAll("label")].find((l) => l.textContent === label)!.getAttribute("for")!) as HTMLInputElement | HTMLTextAreaElement;
async function type(label: string, value: string) {
  const el = field(label);
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => { Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
}
async function post(title = "Promjena termina", body = "Predavanje je u srijedu.") {
  await press("Nova objava");
  await type("Naslov", title);
  await type("Tekst objave", body);
  await press("Pregled");
  await press("Objavi");
}
const note = () => host.querySelector('[data-testid="objava-poruka"]')?.textContent ?? "";

describe("an announcement whose answer was lost", () => {
  it.each([["course", undefined], ["group", "Grupa A"]])("on a %s page: once the list shows it, the preview is closed and it is said to be posted", async (_, groupName) => {
    await mount(groupName);
    lose = "after";
    await post();
    expect(stored).toHaveLength(1);
    expect(stored[0]!.groupId).toBe(groupName === undefined ? null : GROUP);
    expect(button("Objavi")).toBeUndefined();
    expect(note()).toContain("Objava je poslana.");
    // The same text written again is meant: it is an announcement of its own.
    await post();
    expect(stored).toHaveLength(2);
  });

  it("that did not reach the server stays in the preview and a second press posts it once", async () => {
    await mount();
    lose = "before";
    await post();
    expect(note()).toContain("Nije potvrđeno je li objava poslana.");
    await press("Objavi");
    expect(stored).toHaveLength(1);
    expect(note()).toContain("Objava je poslana.");
  });

  it("pressed again before the list was read is posted once", async () => {
    await mount();
    let release!: () => void;
    hold = new Promise((resolve) => { release = resolve; });
    lose = "after";
    await post();
    expect(note()).toContain("Nije potvrđeno je li objava poslana.");
    await press("Objavi");
    await act(async () => { release(); });
    expect(stored).toHaveLength(1);
    expect(note()).toContain("Objava je poslana.");
  });

  it("a draft changed before the list shows it stays in the form", async () => {
    await mount();
    let release!: () => void;
    hold = new Promise((resolve) => { release = resolve; });
    lose = "after";
    await post();
    await press("Natrag na uređivanje");
    await type("Tekst objave", "Predavanje je u četvrtak.");
    await act(async () => { release(); });
    expect(field("Tekst objave").value).toBe("Predavanje je u četvrtak.");
    expect(note()).not.toContain("Nije potvrđeno");
    await press("Pregled");
    await press("Objavi");
    expect(stored.map((row) => row.body)).toEqual(["Predavanje je u srijedu.", "Predavanje je u četvrtak."]);
  });
});
