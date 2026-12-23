// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import type { TeacherCourse } from "../../../../../../src/components/teacher/teacher-courses-read";
import { serverPort } from "../n04/announcements/model";
import { NewAnnouncement } from "./TeacherDashboard";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };
const courses = ["Seminar", "Praksa"].map((name, i) => ({
  id: "c" + i, name, academicYear: "2026/2027", aiPolicy: "partially_allowed", assignments: [],
})) as unknown as TeacherCourse[];

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const launcher = () => document.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!;
const title = () => document.querySelector<HTMLInputElement>("dialog form input")!;
const body = () => document.querySelector<HTMLTextAreaElement>("dialog form textarea")!;
const recipient = () => document.querySelector<HTMLSelectElement>("dialog form select")!;
const picker = () => document.querySelector<HTMLSelectElement>("dialog select")!;
const click = async (control: HTMLElement) => { await act(async () => control.click()); };
const close = () => click(document.querySelector<HTMLButtonElement>('button[aria-label="Zatvori"]')!);
const action = (label: string) => click([...document.querySelectorAll<HTMLButtonElement>("dialog button")].find(b => b.textContent === label)!);
async function enter(control: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control), "value")!.set!.call(control, value);
    control.dispatchEvent(new Event(control instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  });
}
async function start() {
  const groups = vi.spyOn(serverPort, "groups").mockResolvedValue([{ id: "g1", name: "Grupa 1" }]);
  const post = vi.spyOn(serverPort, "post").mockResolvedValue({ kind: "unknown" });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root?.render(h(NewAnnouncement, { courses })));
  await click(launcher());
  await enter(recipient(), "g1");
  await enter(title(), "Promjena termina");
  await enter(body(), "Dolazak u petak.");
  return { groups, post };
}

it("returns from Escape to the saved fields, isolates courses and clears only a confirmed post", async () => {
  const { post } = await start();
  await action("Pregled");
  await act(async () => { document.querySelector("dialog")!.dispatchEvent(new Event("cancel", { cancelable: true })); });
  expect(launcher().textContent).toBe("Nastavi objavu");
  await click(launcher());
  expect(title().value).toBe("Promjena termina");
  expect(recipient().value).toBe("g1");
  await enter(picker(), "c1");
  expect(body().value).toBe("");
  expect(recipient().value).toBe("");
  await enter(body(), "Drugi kolegij");
  await close();
  await click(launcher());
  expect(body().value).toBe("Drugi kolegij");
  await enter(picker(), "c0");
  expect(body().value).toBe("Dolazak u petak.");
  expect(post).not.toHaveBeenCalled();
  await action("Pregled");
  await action("Objavi");
  await close();
  await click(launcher());
  expect(post).toHaveBeenCalledTimes(1);
  expect(title().value).toBe("Promjena termina");
  post.mockResolvedValue({ kind: "posted", announcement: {
    announcementId: "a1", groupId: "g1", title: title().value, body: body().value,
    createdAt: "2026-12-01T10:00:00.000Z", correctsId: null,
  } });
  await action("Pregled");
  await action("Objavi");
  // The dialog shows no list of announcements, so it says nothing about which ones were already on screen.
  expect(post).toHaveBeenLastCalledWith("c0", { title: "Promjena termina", body: "Dolazak u petak.", groupId: "g1" }, undefined);
  await close();
  expect(launcher().textContent).toContain("Nova objava");
  await click(launcher());
  expect(title().value).toBe("");
  expect(body().value).toBe("");
  await enter(picker(), "c1");
  expect(body().value).toBe("Drugi kolegij");
});

it("rechecks the group on reopen and never redirects a draft to the entire course", async () => {
  const { groups, post } = await start();
  await close();
  groups.mockResolvedValue([]);
  await click(launcher());
  await action("Pregled");
  expect(body().value).toBe("Dolazak u petak.");
  expect(document.querySelector('[data-testid="objava-pregled"]')).toBeNull();
  expect(document.querySelector('dialog [role="alert"]')).not.toBeNull();
  expect(post).not.toHaveBeenCalled();
});
