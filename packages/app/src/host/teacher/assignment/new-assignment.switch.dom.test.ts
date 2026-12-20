// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { HostContext, type HostValue } from "../../context";
import { leaveFor } from "@/client/api";
import NewAssignmentPage from "./new-assignment";

vi.mock("@/client/api", async (original) => ({ ...(await original<object>()), leaveFor: vi.fn() }));
vi.mock("@/components/teacher/teacher-courses-read", () => ({
  readTeacherCourses: async () => ({ kind: "ready", courses: ["a", "b"].map(id => ({
    id, name: "Kolegij " + id, academicYear: "2026/2027", aiPolicy: "partially_allowed", assignments: [],
  })) }),
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };
const host = { base: "/aplikacija", page: { path: "/nastavnik/zadatak/novi" }, role: "teacher" } as unknown as HostValue;
let root: Root;
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
async function mount(courseId: string | string[]) {
  vi.stubGlobal("fetch", async () => { throw new Error("offline"); });
  root = createRoot(document.body.appendChild(document.createElement("main")));
  await act(async () => root.render(h(HostContext.Provider, { value: host }, h(NewAssignmentPage, { courseId }))));
}
const button = (text: string) => [...document.querySelectorAll("button")].find(b => b.textContent === text)!;
const select = () => document.querySelector<HTMLSelectElement>("select")!;
async function changeCourse() {
  await act(async () => {
    select().value = "b";
    select().dispatchEvent(new Event("change", { bubbles: true }));
  });
}
it("keeps the typed title and original destination until an explicit course change", async () => {
  await mount("a");
  const input = document.querySelector<HTMLInputElement>('input[maxlength="160"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "Moja tema");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await changeCourse();
  expect(select().value).toBe("a");
  const target = "/aplikacija/nastavnik/zadatak/novi?kolegij=b";
  expect(document.querySelector('dialog a[target="_blank"]')?.getAttribute("href")).toBe(target);
  await act(async () => button("Ostani na obrascu").click());
  expect(leaveFor).not.toHaveBeenCalled();
  expect(document.querySelector('input[maxlength="160"]')).toBe(input);
  expect(input.value).toBe("Moja tema");
  await changeCourse();
  await act(async () => button("Odbaci izmjene i nastavi").click());
  expect(leaveFor).toHaveBeenCalledExactlyOnceWith(target);
});
it("does not claim an untouched form has unsaved edits", async () => {
  await mount("a");
  await changeCourse();
  expect(button("Promijeni kolegij")).toBeTruthy();
  expect(document.querySelector('dialog a[target="_blank"]')).toBeNull();
});
it("does not silently select a course for a repeated query parameter", async () => {
  await mount(["a", "b"]);
  expect(document.querySelector('[role="alert"]')).not.toBeNull();
  expect(document.querySelector("select, input")).toBeNull();
});
