// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { Row } from "./TasksDesk";
import { forgetDetails } from "./details";
import { protoDateTime } from "./format";
import { homeText as t } from "./messages.hr";
import type { TaskRow } from "./model";
import { installFakePlanServer, settlePlans } from "./plan-fake.test-support";
import { setPlanClient } from "./plan-store";

const read = vi.hoisted(() => vi.fn());
vi.mock("../../../../../../src/client/student-notice.ts", () => ({ readStudentNotice: read }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("../../shell/pins/PinButton", () => ({ PinButton: () => null }));
vi.mock("../courses/extension-request/RequestPanel", () => ({ default: () => h("button", { "data-extension": true }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
const dueAt = "2099-01-30T06:00:00Z";
const ready = { kind: "available", view: { instructions: "Opišite istraživanje.", wordMin: 400, wordMax: 600 } };
const task: TaskRow = {
  id: "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d81", title: "Probni esej", course: "Metode istraživanja", kind: "rad",
  typeLabel: "Esej", dueAt, originalDueAt: dueAt, extended: false, practice: false,
};
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  setPlanClient(null);
  forgetDetails();
  read.mockReset();
});

async function mount(row: TaskRow) {
  installFakePlanServer();
  const host = document.createElement("ul");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root.render(h(Row, { row, now: Date.parse("2026-12-20T12:00:00Z"), base: "/aplikacija" })); await settlePlans(); });
  const toggle = host.querySelector<HTMLButtonElement>("button[aria-controls]")!;
  toggle.focus();
  expect(read).not.toHaveBeenCalled();
  await act(async () => toggle.click());
  expect(document.activeElement).toBe(toggle);
  return { host, toggle, panel: document.getElementById(toggle.getAttribute("aria-controls")!)! };
}

function escape(target: HTMLElement) {
  const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
  act(() => { target.dispatchEvent(event); });
  return event.defaultPrevented;
}

it("retries rejected instructions inline without losing a draft or stealing focus during the read", async () => {
  read.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(ready);
  const { toggle, panel } = await mount(task);
  const retry = Array.from(panel.querySelectorAll("button")).find(b => b.textContent === t.retry)!;
  const input = panel.querySelector<HTMLInputElement>('input[type="text"]')!;
  input.focus();
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "Moja bilješka");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(escape(input)).toBe(false);
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  retry.focus();
  await act(async () => retry.click());
  expect(read).toHaveBeenCalledTimes(2);
  expect(panel.textContent).toContain(ready.view.instructions);
  expect(panel.textContent).toContain("400 do 600");
  expect(panel.querySelector<HTMLInputElement>('input[type="text"]')?.value).toBe("Moja bilješka");
  expect(document.activeElement).toBe(panel.querySelector('[aria-live="polite"]'));
});

it("returns focus to the disclosure on Escape and retains cached instructions", async () => {
  read.mockResolvedValue(ready);
  const { toggle, panel } = await mount(task);
  const extension = panel.querySelector<HTMLButtonElement>("[data-extension]")!;
  extension.focus();
  expect(escape(extension)).toBe(true);
  expect(panel.isConnected).toBe(false);
  expect(document.activeElement).toBe(toggle);
  await act(async () => toggle.click());
  expect(read).toHaveBeenCalledTimes(1);
  expect(escape(toggle)).toBe(true);
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
});

it.each([dueAt, null])("shows the revision deadline only if supplied and never requests an assignment extension (%s)", async deadline => {
  read.mockResolvedValue(ready);
  const { panel } = await mount({ ...task, dueAt: deadline ?? "", revision: { dueAt: deadline, createdAt: "2026-12-19T13:00:00Z" } });
  if (deadline) expect(panel.textContent).toContain(t.revisionDue.replace("{due}", protoDateTime(deadline)));
  else expect(panel.textContent).not.toContain("Rok za doradu");
  expect(panel.querySelector("[data-extension]")).toBeNull();
});
