// @vitest-environment jsdom
// ARH-W2: an export whose answer never came is said to be unconfirmed and the list is read again. Invented data only.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { StudentDataExportCall } from "@/client/student-data-export";

import { HostContext } from "../../context";
import StudentDataExportPage from "./StudentDataExportPage";
import { studentDataExportMessages as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let host: HTMLElement;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const EXPORT = "e1302000-0000-4000-8000-000000000001";
const STUDENT = "c1302000-0000-4000-8000-000000000001";

async function mount(role: string, write: () => Promise<unknown>) {
  const reads = vi.fn();
  const call = (async (id: string) => {
    if (!id.endsWith(".get")) return write();
    reads();
    return { ok: true, status: 200, body: { exports: [{ exportId: EXPORT, state: "requested", requestedAt: "2026-12-01T08:00:00.000Z", expiresAt: null }] } };
  }) as unknown as StudentDataExportCall;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  const value = { role, base: "/aplikacija", page: { label: t.title } } as never;
  await act(async () => { root.render(createElement(HostContext.Provider, { value }, createElement(StudentDataExportPage, { call }))); });
  await settle();
  return reads;
}
const control = (label: string) => [...host.querySelectorAll("label")].find((l) => l.textContent?.startsWith(label))!.control as HTMLInputElement | HTMLSelectElement;
const fill = (label: string, value: string) => act(async () => {
  const input = control(label);
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input) as object, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
});
const press = async (label: string) => {
  await act(async () => { [...host.querySelectorAll("button")].filter((b) => b.textContent === label).at(-1)!.click(); });
  await settle();
};
const alerts = () => [...host.querySelectorAll('[role="alert"]')].map((el) => el.textContent);
const lost = () => Promise.reject(new TypeError("offline"));

afterEach(() => { act(() => root.unmount()); host.remove(); });

describe("an unknown outcome", () => {
  it("of an approval is an alert that sends to the list, read again", async () => {
    const reads = await mount("admin", lost);
    await press(t.labels.approve);
    await fill(t.labels.reference, "IZM-2026-7");
    await press(t.labels.approve);
    expect(alerts()).toContain(t.approveUnconfirmed);
    expect(host.textContent).not.toContain(t.approved);
    expect(reads).toHaveBeenCalledTimes(2);
  });

  it("of a request does not say that nothing changed", async () => {
    await mount("staff", lost);
    await fill(t.labels.studentId, STUDENT);
    await fill(t.labels.identityDocument, "passport");
    await act(async () => { host.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click(); });
    await fill(t.labels.note, "IZM 7");
    await press(t.labels.request);
    expect(alerts()).toContain(t.requestUnconfirmed);
    expect(host.textContent).not.toContain(t.requested);
  });
});
