// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("../../shell/pins/PinButton", () => ({ PinButton: () => null }));
vi.mock("./details", () => ({ useDetails: () => ({ kind: "ready", instructions: "Probne upute.", words: null }) }));
vi.mock("../courses/extension-request/RequestPanel", () => ({ default: () => null }));
import { TasksDesk } from "./TasksDesk";
import type { TaskRow } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | undefined;
beforeEach(() => window.localStorage.clear());
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
});

const ID = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d81";
const row = (kind: TaskRow["kind"]): TaskRow =>
  ({
    id: ID,
    title: "Probni esej",
    course: "Probni kolegij",
    dueAt: "2099-01-10T19:59:00.000Z",
    kind,
    extended: false,
    practice: false,
  }) as unknown as TaskRow;
vi.mock("./Guide", () => ({ Guide: () => null }));

it("keeps the first task in its group and shows only the heading when folded", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const rows = [
    row("zadatak"),
    { ...row("zadatak"), id: ID.slice(0, -1) + "2", title: "Drugi esej", dueAt: "2099-01-10T21:00:00.000Z" },
  ] as TaskRow[];
  await act(async () => {
    root?.render(
      h(TasksDesk, {
        rows,
        now: Date.parse("2099-01-09T10:00:00Z"),
        base: "/aplikacija" as never,
        order: "rok",
        onOrder: vi.fn(),
      }),
    );
  });
  const group = host.querySelector("details")!;
  expect(group.querySelectorAll("li")).toHaveLength(2);
  expect(host.querySelector("[data-lead]")).toBeNull();
  expect(group.nextElementSibling).toBeNull();
  const click = async (el: HTMLElement) =>
    act(async () => {
      el.click();
      await new Promise((resolve) => setTimeout(resolve, 15));
    });
  await click(group.querySelector("summary")!);
  expect(group.open).toBe(false);
  expect(group.nextElementSibling).toBeNull();
  expect(group.querySelector("summary")?.textContent).not.toContain("esej");
  await click(group.querySelector("summary")!);
  expect(group.open).toBe(true);
  expect(group.querySelectorAll("li")).toHaveLength(2);
});
