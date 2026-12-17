// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { PlanOutcome } from "./PlanOutcome";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const api = vi.hoisted(() => vi.fn());
vi.mock("@/client/api", () => ({ createApi: () => api }));

it("distinguishes a seminar from a thesis and never offers the student a consent action", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  api.mockResolvedValueOnce({ ok: false, status: 404 });
  await act(async () => root.render(createElement(PlanOutcome, { documentId: "a", teacher: true })));
  expect(host.textContent).toContain("Prihvaćanje stavki ne znači");
  expect(host.querySelector("button")).toBeNull();
  const response = { state: "none", requiredForSubmission: false, history: [], comment: null, changedAt: null };
  api.mockResolvedValueOnce({ ok: true, body: response });
  await act(async () => root.render(createElement(PlanOutcome, { key: "b", documentId: "b", teacher: false })));
  expect(host.textContent).toContain("Suglasnost još nije dana");
  expect(host.querySelectorAll("button")).toHaveLength(1);
  api.mockResolvedValueOnce({ ok: true, body: { ...response, state: "given", comment: "Dobro." } });
  await act(async () => host.querySelector("button")!.click());
  expect(host.textContent).toContain("Suglasnost je dana");
  expect(host.textContent).toContain("Dobro.");
  expect(api.mock.calls.every(([op]) => op === "work.mentor-consent.get")).toBe(true);
  await act(async () => root.unmount());
});
